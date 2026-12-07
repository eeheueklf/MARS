import { useState, useRef } from 'react'
import { Todo } from '../types/todo'
import {
  formatShortDate, todayStr, thisWeekStr, weekStartStr, addWeeks, addDays, formatWeekRange, relativeWeekName,
} from '../utils/date'

function weekLabel(week: string): string {
  const rel = relativeWeekName(week)
  return rel ? `${rel} · ${formatWeekRange(week)}` : formatWeekRange(week)
}

function tomorrowStr(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// 내일부터 n일 — 'YYYY-MM-DD' 로컬 날짜
function nextNDays(n: number): string[] {
  const out: string[] = []
  const base = new Date()
  for (let i = 1; i <= n; i++) {
    const d = new Date(base)
    d.setDate(base.getDate() + i)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    out.push(`${y}-${m}-${day}`)
  }
  return out
}

type AddMode = 'today' | 'scheduled' | 'daily' | 'week' | 'event'

interface AddOptions {
  date?: string
  repeat?: 'daily'
  parentId?: string
  week?: string
  kind?: 'task' | 'event'
}

interface Props {
  todayTodos: Todo[]
  todayEvents: Todo[]
  upcomingEvents: Todo[]
  overdueTodos: Todo[]
  scheduledTodos: Todo[]
  weekTodos: Todo[]
  pastWeekTodos: Todo[]
  upcomingWeekTodos: Todo[]
  onToggle: (id: string) => void
  onRemove: (id: string) => void
  onAdd: (text: string, options?: AddOptions) => void
  onMoveToToday: (id: string) => void
  onMoveToDate: (id: string, date: string) => void
  onMoveToWeek: (id: string, week: string) => void
  getChildren: (parentId: string) => Todo[]
  onMoveTodo: (dragId: string, targetId: string, position: 'before' | 'after') => void
  onUpdate: (id: string, text: string) => void
  onSkip: (id: string) => void
}

type DropTarget = { id: string; position: 'before' | 'after' } | null

export function TodoList({
  todayTodos, todayEvents, upcomingEvents,
  overdueTodos, scheduledTodos,
  weekTodos, pastWeekTodos, upcomingWeekTodos,
  onToggle, onRemove, onAdd, onMoveToToday, onMoveToDate, onMoveToWeek,
  getChildren, onMoveTodo, onUpdate, onSkip,
}: Props) {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<AddMode>('today')
  const [scheduleDate, setScheduleDate] = useState('')
  const [addWeek, setAddWeek] = useState(thisWeekStr)
  const [eventDate, setEventDate] = useState(todayStr)
  const eventPickerRef = useRef<HTMLInputElement>(null)
  const [movingWeekId, setMovingWeekId] = useState<string | null>(null)
  const weekPickerRef = useRef<HTMLInputElement>(null)
  const weekMovePickerRef = useRef<HTMLInputElement>(null)
  const [addingChildOf, setAddingChildOf] = useState<string | null>(null)
  const [childInput, setChildInput] = useState('')
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget>(null)
  const [emptyDropHover, setEmptyDropHover] = useState<string | null>(null)
  const draggedIdRef = useRef<string | null>(null)
  const dropTargetRef = useRef<DropTarget>(null)
  const emptyDropHoverRef = useRef<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set())
  const [postponingId, setPostponingId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const datePickerRef = useRef<HTMLInputElement>(null)
  const postponePickerRef = useRef<HTMLInputElement>(null)
  const [redatingId, setRedatingId] = useState<string | null>(null)
  const donePickerRef = useRef<HTMLInputElement>(null)

  const toggleCollapse = (id: string) =>
    setCollapsedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })

  const parentIds = new Set(todayTodos.filter(t => t.parentId).map(t => t.parentId!))
  const countableTodos = todayTodos.filter(t => !parentIds.has(t.id))
  const done = countableTodos.filter(t => t.done).length
  const total = countableTodos.length

  const startEdit = (id: string, currentText: string) => {
    setEditingId(id)
    setEditText(currentText)
  }

  const commitEdit = () => {
    if (editingId && editText.trim()) {
      onUpdate(editingId, editText.trim())
    }
    setEditingId(null)
    setEditText('')
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditText('')
  }

  const handleEditKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitEdit()
    else if (e.key === 'Escape') cancelEdit()
  }

  const handleAdd = () => {
    const text = input.trim()
    if (!text) return
    if (mode === 'event') {
      onAdd(text, { kind: 'event', date: eventDate })
      setInput('')
      return
    }
    if (mode === 'week') {
      onAdd(text, { week: addWeek })
      setInput('')
      return
    }
    const options: AddOptions | undefined =
      mode === 'scheduled' ? { date: scheduleDate }
        : mode === 'daily' ? { repeat: 'daily' }
          : undefined
    onAdd(text, options)
    setInput('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleAdd()
  }

  const submitChild = (parentId: string) => {
    const text = childInput.trim()
    if (!text) {
      setAddingChildOf(null)
      setChildInput('')
      return
    }
    onAdd(text, { parentId })
    setChildInput('')
    setAddingChildOf(null)
  }

  const handleChildKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, parentId: string) => {
    if (e.key === 'Enter') submitChild(parentId)
    else if (e.key === 'Escape') {
      setAddingChildOf(null)
      setChildInput('')
    }
  }

  const handleDragStart = (e: React.DragEvent, id: string) => {
    draggedIdRef.current = id
    setDraggedId(id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', id)
  }

  const handleDragOver = (e: React.DragEvent, id: string) => {
    if (!draggedIdRef.current || draggedIdRef.current === id) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const midY = rect.top + rect.height / 2
    const position: 'before' | 'after' = e.clientY < midY ? 'before' : 'after'
    if (dropTargetRef.current?.id !== id || dropTargetRef.current.position !== position) {
      dropTargetRef.current = { id, position }
      setDropTarget({ id, position })
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    const related = e.relatedTarget as Node | null
    if (related && (e.currentTarget as HTMLElement).contains(related)) return
    dropTargetRef.current = null
    setDropTarget(null)
  }

  const handleDrop = (e: React.DragEvent, id: string) => {
    e.preventDefault()
    const dt = dropTargetRef.current
    const did = draggedIdRef.current
    if (did && did !== id && dt?.id === id) {
      onMoveTodo(did, id, dt.position)
    }
    draggedIdRef.current = null
    dropTargetRef.current = null
    setDraggedId(null)
    setDropTarget(null)
  }

  const handleDragEnd = () => {
    draggedIdRef.current = null
    dropTargetRef.current = null
    emptyDropHoverRef.current = null
    setDraggedId(null)
    setDropTarget(null)
    setEmptyDropHover(null)
  }

  const handleEmptyDateDragOver = (e: React.DragEvent, date: string) => {
    if (!draggedIdRef.current) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (emptyDropHoverRef.current !== date) {
      emptyDropHoverRef.current = date
      setEmptyDropHover(date)
    }
  }

  const handleEmptyDateDragLeave = (e: React.DragEvent) => {
    const related = e.relatedTarget as Node | null
    if (related && (e.currentTarget as HTMLElement).contains(related)) return
    emptyDropHoverRef.current = null
    setEmptyDropHover(null)
  }

  const handleEmptyDateDrop = (e: React.DragEvent, date: string) => {
    e.preventDefault()
    const dragId = draggedIdRef.current
    if (dragId) onMoveToDate(dragId, date)
    draggedIdRef.current = null
    dropTargetRef.current = null
    emptyDropHoverRef.current = null
    setDraggedId(null)
    setDropTarget(null)
    setEmptyDropHover(null)
  }

  const dropClass = (id: string) => {
    if (dropTarget?.id !== id) return ''
    return dropTarget.position === 'before' ? ' drop-before' : ' drop-after'
  }
  const draggingClass = (id: string) => (draggedId === id ? ' dragging' : '')

  const rootToday = todayTodos.filter(t => !t.parentId)

  const overdueRoots = overdueTodos.filter(t => !t.parentId)
  const overdueByDate = overdueRoots.reduce<Record<string, Todo[]>>((acc, t) => {
    const d = t.date!
    if (!acc[d]) acc[d] = []
    acc[d].push(t)
    return acc
  }, {})

  const upcomingLimit = nextNDays(7)[6]
  const rootScheduled = scheduledTodos.filter(t => !t.parentId)
  const upcomingByDate = [...rootScheduled, ...upcomingEvents]
    .filter(t => t.date! <= upcomingLimit)
    .reduce<Record<string, Todo[]>>((acc, t) => {
      const d = t.date!
      if (!acc[d]) acc[d] = []
      acc[d].push(t)
      return acc
    }, {})

  const draggedTodo = draggedId
    ? [...todayTodos, ...todayEvents, ...upcomingEvents, ...scheduledTodos, ...weekTodos, ...upcomingWeekTodos, ...pastWeekTodos]
        .find(t => t.id === draggedId)
    : null
  // 하위 항목(parentId 있음)은 부모와 분리될 수 있어서 빈 슬롯 드롭 대상에서 제외
  const showEmptySlots = !!draggedTodo && draggedTodo.repeat !== 'daily' && !draggedTodo.parentId
  const emptyFutureDates = showEmptySlots
    ? nextNDays(7).filter(d => !(d in upcomingByDate))
    : []
  const upcomingDateKeys = Array.from(
    new Set([...Object.keys(upcomingByDate), ...emptyFutureDates])
  ).sort((a, b) => a.localeCompare(b))

  const placeholder =
    mode === 'event' ? `${eventDate === todayStr() ? '오늘' : formatShortDate(eventDate)} 일정 ⏎`
      : mode === 'scheduled' ? `${scheduleDate}에 할 일`
        : mode === 'daily' ? '매일 반복할 일 ⏎'
          : mode === 'week' ? `${relativeWeekName(addWeek) ?? formatWeekRange(addWeek)} 할 일 ⏎`
            : '새 할 일 ⏎'

  const canHaveChildren = (t: Todo) => t.repeat !== 'daily' && !t.parentId && !t.week

  const thisWeek = thisWeekStr()

  const groupByWeek = (todos: Todo[]) =>
    todos.reduce<Record<string, Todo[]>>((acc, t) => {
      (acc[t.week!] ??= []).push(t)
      return acc
    }, {})
  const pastByWeek = groupByWeek(pastWeekTodos)
  const upcomingByWeek = groupByWeek(upcomingWeekTodos.filter(t => t.week! <= upcomingLimit))

  const openWeekMove = (id: string) => {
    setMovingWeekId(id)
    weekMovePickerRef.current?.showPicker()
  }

  return (
    <div className="todo-view">
      {todayEvents.length > 0 && (
        <div className="todo-events">
          <div className="todo-events-header">일정</div>
          <ul className="todo-events-list">
            {todayEvents.map(ev => (
              <li
                key={ev.id}
                className={`todo-event-item${dropClass(ev.id)}${draggingClass(ev.id)}`}
                draggable={editingId !== ev.id}
                onDragStart={e => handleDragStart(e, ev.id)}
                onDragOver={e => handleDragOver(e, ev.id)}
                onDragLeave={handleDragLeave}
                onDrop={e => handleDrop(e, ev.id)}
                onDragEnd={handleDragEnd}
              >
                <span className="todo-event-marker" />
                {editingId === ev.id ? (
                  <input
                    className="todo-event-text todo-inline-edit"
                    value={editText}
                    onChange={e => setEditText(e.target.value)}
                    onKeyDown={handleEditKeyDown}
                    onBlur={commitEdit}
                    autoFocus
                  />
                ) : (
                  <span className="todo-event-text" onDoubleClick={() => startEdit(ev.id, ev.text)}>
                    {ev.text}
                  </span>
                )}
                <button className="todo-del-btn" onClick={() => onRemove(ev.id)}>×</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {overdueRoots.length > 0 && (
        <div className="todo-overdue">
          <div className="todo-overdue-header">OVERDUE</div>
          {Object.entries(overdueByDate)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([d, todos]) => (
              <div key={d} className="todo-overdue-group">
                <div className="todo-overdue-date">{formatShortDate(d)}</div>
                {todos.map(t => {
                  const children = getChildren(t.id)
                  return (
                    <div key={t.id}>
                      <div className="todo-overdue-item">
                        <span className="todo-overdue-text">{t.text}</span>
                        <button className="todo-move-btn" onClick={() => onMoveToToday(t.id)}>
                          오늘로
                        </button>
                        <button className="todo-skip-btn" onClick={() => onSkip(t.id)} title="안 한 상태로 넘기기">
                          넘기기
                        </button>
                        <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                      </div>
                      {children.map(c => (
                        <div key={c.id} className="todo-overdue-item todo-child-row">
                          <span className="todo-overdue-text">{c.text}</span>
                          <button className="todo-del-btn" onClick={() => onRemove(c.id)}>×</button>
                        </div>
                      ))}
                    </div>
                  )
                })}
              </div>
            ))}
        </div>
      )}

      {pastWeekTodos.length > 0 && (
        <div className="todo-overdue">
          <div className="todo-overdue-header">지난 주 남은 일</div>
          {Object.entries(pastByWeek)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([w, todos]) => (
              <div key={w} className="todo-overdue-group">
                <div className="todo-overdue-date">{weekLabel(w)}</div>
                {todos.map(t => (
                  <div key={t.id} className="todo-overdue-item">
                    <span className="todo-overdue-text">{t.text}</span>
                    <button className="todo-move-btn" onClick={() => onMoveToWeek(t.id, thisWeek)}>
                      이번 주로
                    </button>
                    <button className="todo-skip-btn" onClick={() => onToggle(t.id)} title="오늘 한 일로 완료 처리">
                      완료
                    </button>
                    <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                  </div>
                ))}
              </div>
            ))}
        </div>
      )}

      {weekTodos.length > 0 && (
        <div className="todo-week">
          <div className="todo-today-header">
            <span>THIS WEEK <span className="todo-week-range">{formatWeekRange(thisWeek)}</span></span>
            <span className="todo-today-count">{weekTodos.length}개 남음</span>
          </div>
          <ul className="todo-week-list">
            {weekTodos.map(t => (
              <li
                key={t.id}
                className={`todo-item${dropClass(t.id)}${draggingClass(t.id)}`}
                draggable={editingId !== t.id}
                onDragStart={e => handleDragStart(e, t.id)}
                onDragOver={e => handleDragOver(e, t.id)}
                onDragLeave={handleDragLeave}
                onDrop={e => handleDrop(e, t.id)}
                onDragEnd={handleDragEnd}
              >
                <label className="check-round" onClick={e => e.stopPropagation()}>
                  <input type="checkbox" checked={false} onChange={() => onToggle(t.id)} />
                  <span className="check-round-box">
                    <svg className="check-round-mark" viewBox="0 0 16 16" aria-hidden="true">
                      <polyline points="4,8.5 7,11.5 12,5" pathLength={100} />
                    </svg>
                  </span>
                </label>
                {editingId === t.id ? (
                  <input
                    className="todo-item-text todo-inline-edit"
                    value={editText}
                    onChange={e => setEditText(e.target.value)}
                    onKeyDown={handleEditKeyDown}
                    onBlur={commitEdit}
                    autoFocus
                    onClick={e => e.stopPropagation()}
                  />
                ) : (
                  <span className="todo-item-text" onDoubleClick={() => startEdit(t.id, t.text)}>{t.text}</span>
                )}
                <button className="todo-postpone-btn" title="다른 주로 옮기기" onClick={() => openWeekMove(t.id)}>⬇️</button>
                <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="todo-today">
        <div className="todo-today-header">
          <span>TODAY</span>
          {total > 0 && <span className="todo-today-count">{done} / {total}</span>}
        </div>
        <ul className="todo-today-list">
          {rootToday.map(t => {
            const children = getChildren(t.id)
            return (
              <li key={t.id} className="todo-parent-block">
                <div
                  className={`todo-item${t.done ? ' done' : ''}${dropClass(t.id)}${draggingClass(t.id)}`}
                  draggable={editingId !== t.id}
                  onDragStart={e => handleDragStart(e, t.id)}
                  onDragOver={e => handleDragOver(e, t.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={e => handleDrop(e, t.id)}
                  onDragEnd={handleDragEnd}
                >
                  {children.length > 0 ? (
                    <button
                      className="todo-collapse-btn"
                      onClick={e => { e.stopPropagation(); toggleCollapse(t.id) }}
                    >
                      {collapsedIds.has(t.id) ? '▶' : '▼'}
                    </button>
                  ) : (
                    <label className="check-round" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={t.done} onChange={() => onToggle(t.id)} />
                      <span className="check-round-box">
                        <svg className="check-round-mark" viewBox="0 0 16 16" aria-hidden="true">
                          <polyline points="4,8.5 7,11.5 12,5" pathLength={100} />
                        </svg>
                      </span>
                    </label>
                  )}
                  {editingId === t.id ? (
                    <input
                      className="todo-item-text todo-inline-edit"
                      value={editText}
                      onChange={e => setEditText(e.target.value)}
                      onKeyDown={handleEditKeyDown}
                      onBlur={commitEdit}
                      autoFocus
                      onClick={e => e.stopPropagation()}
                    />
                  ) : (
                    <span className="todo-item-text" onDoubleClick={() => startEdit(t.id, t.text)}>{t.text}</span>
                  )}
                  {t.repeat === 'daily' && <span className="todo-repeat-badge" title="매일 반복">↻</span>}
                  {canHaveChildren(t) && (
                    <button
                      className="todo-add-child-btn"
                      onClick={() => {
                        setAddingChildOf(t.id)
                        setChildInput('')
                      }}
                      title="하위 항목 추가"
                    >+</button>
                  )}
                  {t.repeat !== 'daily' && (t.done ? (
                    <button
                      className="todo-postpone-btn"
                      title="한 날짜 바꾸기"
                      onClick={() => {
                        setRedatingId(t.id)
                        donePickerRef.current?.showPicker()
                      }}
                    >📅</button>
                  ) : (
                    <button
                      className="todo-postpone-btn"
                      title="미루기"
                      onClick={() => {
                        setPostponingId(t.id)
                        postponePickerRef.current?.showPicker()
                      }}
                    >⬇️</button>
                  ))}
                  <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                </div>

                {!collapsedIds.has(t.id) && children.map(c => (
                  <div
                    key={c.id}
                    className={`todo-item todo-child-row${c.done ? ' done' : ''}${dropClass(c.id)}${draggingClass(c.id)}`}
                    draggable={editingId !== c.id}
                    onDragStart={e => handleDragStart(e, c.id)}
                    onDragOver={e => handleDragOver(e, c.id)}
                    onDragLeave={handleDragLeave}
                    onDrop={e => handleDrop(e, c.id)}
                    onDragEnd={handleDragEnd}
                  >
                    <label className="check-round" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={c.done} onChange={() => onToggle(c.id)} />
                      <span className="check-round-box">
                        <svg className="check-round-mark" viewBox="0 0 16 16" aria-hidden="true">
                          <polyline points="4,8.5 7,11.5 12,5" pathLength={100} />
                        </svg>
                      </span>
                    </label>
                    {editingId === c.id ? (
                      <input
                        className="todo-item-text todo-inline-edit"
                        value={editText}
                        onChange={e => setEditText(e.target.value)}
                        onKeyDown={handleEditKeyDown}
                        onBlur={commitEdit}
                        autoFocus
                        onClick={e => e.stopPropagation()}
                      />
                    ) : (
                      <span className="todo-item-text" onDoubleClick={() => startEdit(c.id, c.text)}>{c.text}</span>
                    )}
                    <button className="todo-del-btn" onClick={() => onRemove(c.id)}>×</button>
                  </div>
                ))}

                {addingChildOf === t.id && (
                  <div className="todo-child-input-row">
                    <input
                      className="todo-child-input"
                      value={childInput}
                      onChange={e => setChildInput(e.target.value)}
                      onKeyDown={e => handleChildKeyDown(e, t.id)}
                      onBlur={() => submitChild(t.id)}
                      placeholder="하위 항목 (Enter 저장, Esc 취소)"
                      autoFocus
                    />
                  </div>
                )}
              </li>
            )
          })}
          {rootToday.length === 0 && (
            <li className="todo-empty">오늘 할 일이 없어요</li>
          )}

          {(showEmptySlots || Object.keys(upcomingByDate).length > 0 || Object.keys(upcomingByWeek).length > 0) && (
            <li className="todo-later">
              <div className="todo-later-header">다음에</div>
              {upcomingDateKeys.map(d => {
                const items = upcomingByDate[d] ?? []
                if (items.length === 0) {
                  return (
                    <div key={d} className="todo-later-date-group">
                      <div className="todo-later-date-label">{formatShortDate(d)}</div>
                      <div
                        className={`todo-later-empty-slot${emptyDropHover === d ? ' hover' : ''}`}
                        onDragOver={e => handleEmptyDateDragOver(e, d)}
                        onDragLeave={handleEmptyDateDragLeave}
                        onDrop={e => handleEmptyDateDrop(e, d)}
                      />
                    </div>
                  )
                }
                return (
                  <div key={d} className="todo-later-date-group">
                    <div className="todo-later-date-label">{formatShortDate(d)}</div>
                    {items.map(t => {
                      if (t.kind === 'event') {
                        return (
                          <div
                            key={t.id}
                            className={`todo-later-item${dropClass(t.id)}${draggingClass(t.id)}`}
                            draggable={editingId !== t.id}
                            onDragStart={e => handleDragStart(e, t.id)}
                            onDragOver={e => handleDragOver(e, t.id)}
                            onDragLeave={handleDragLeave}
                            onDrop={e => handleDrop(e, t.id)}
                            onDragEnd={handleDragEnd}
                          >
                            <span className="todo-event-marker" />
                            {editingId === t.id ? (
                              <input
                                className="todo-later-text todo-inline-edit"
                                value={editText}
                                onChange={e => setEditText(e.target.value)}
                                onKeyDown={handleEditKeyDown}
                                onBlur={commitEdit}
                                autoFocus
                                onClick={e => e.stopPropagation()}
                              />
                            ) : (
                              <span className="todo-later-text" onDoubleClick={() => startEdit(t.id, t.text)}>{t.text}</span>
                            )}
                            <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                          </div>
                        )
                      }
                      const children = getChildren(t.id)
                      return (
                        <div key={t.id}>
                          <div
                            className={`todo-later-item${dropClass(t.id)}${draggingClass(t.id)}`}
                            draggable={editingId !== t.id}
                            onDragStart={e => handleDragStart(e, t.id)}
                            onDragOver={e => handleDragOver(e, t.id)}
                            onDragLeave={handleDragLeave}
                            onDrop={e => handleDrop(e, t.id)}
                            onDragEnd={handleDragEnd}
                          >
                            {children.length > 0 && (
                              <button
                                className="todo-collapse-btn"
                                onClick={e => { e.stopPropagation(); toggleCollapse(t.id) }}
                              >
                                {collapsedIds.has(t.id) ? '▶' : '▼'}
                              </button>
                            )}
                            {editingId === t.id ? (
                              <input
                                className="todo-later-text todo-inline-edit"
                                value={editText}
                                onChange={e => setEditText(e.target.value)}
                                onKeyDown={handleEditKeyDown}
                                onBlur={commitEdit}
                                autoFocus
                                onClick={e => e.stopPropagation()}
                              />
                            ) : (
                              <span className="todo-later-text" onDoubleClick={() => startEdit(t.id, t.text)}>{t.text}</span>
                            )}
                            <button className="todo-move-btn" onClick={() => onMoveToToday(t.id)}>⬆️</button>
                            <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                          </div>
                          {!collapsedIds.has(t.id) && children.map(c => (
                            <div
                              key={c.id}
                              className={`todo-later-item todo-child-row${dropClass(c.id)}${draggingClass(c.id)}`}
                              draggable={editingId !== c.id}
                              onDragStart={e => handleDragStart(e, c.id)}
                              onDragOver={e => handleDragOver(e, c.id)}
                              onDragLeave={handleDragLeave}
                              onDrop={e => handleDrop(e, c.id)}
                              onDragEnd={handleDragEnd}
                            >
                              {editingId === c.id ? (
                                <input
                                  className="todo-later-text todo-inline-edit"
                                  value={editText}
                                  onChange={e => setEditText(e.target.value)}
                                  onKeyDown={handleEditKeyDown}
                                  onBlur={commitEdit}
                                  autoFocus
                                  onClick={e => e.stopPropagation()}
                                />
                              ) : (
                                <span className="todo-later-text" onDoubleClick={() => startEdit(c.id, c.text)}>{c.text}</span>
                              )}
                              <button className="todo-del-btn" onClick={() => onRemove(c.id)}>×</button>
                            </div>
                          ))}
                        </div>
                      )
                    })}
                  </div>
                )
              })}
              {Object.entries(upcomingByWeek)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([w, items]) => (
                  <div key={w} className="todo-later-date-group">
                    <div className="todo-later-date-label">{weekLabel(w)}</div>
                    {items.map(t => (
                      <div
                        key={t.id}
                        className={`todo-later-item${dropClass(t.id)}${draggingClass(t.id)}`}
                        draggable={editingId !== t.id}
                        onDragStart={e => handleDragStart(e, t.id)}
                        onDragOver={e => handleDragOver(e, t.id)}
                        onDragLeave={handleDragLeave}
                        onDrop={e => handleDrop(e, t.id)}
                        onDragEnd={handleDragEnd}
                      >
                        <span className="todo-week-marker" />
                        {editingId === t.id ? (
                          <input
                            className="todo-later-text todo-inline-edit"
                            value={editText}
                            onChange={e => setEditText(e.target.value)}
                            onKeyDown={handleEditKeyDown}
                            onBlur={commitEdit}
                            autoFocus
                            onClick={e => e.stopPropagation()}
                          />
                        ) : (
                          <span className="todo-later-text" onDoubleClick={() => startEdit(t.id, t.text)}>{t.text}</span>
                        )}
                        <button className="todo-move-btn" title="이번 주로" onClick={() => onMoveToWeek(t.id, thisWeek)}>⬆️</button>
                        <button className="todo-move-btn" title="다른 주로 옮기기" onClick={() => openWeekMove(t.id)}>📅</button>
                        <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                      </div>
                    ))}
                  </div>
                ))}
            </li>
          )}
        </ul>
      </div>

      <input
        ref={postponePickerRef}
        type="date"
        style={{ display: 'none' }}
        min={tomorrowStr()}
        onChange={e => {
          const val = e.target.value
          if (val && postponingId) {
            onMoveToDate(postponingId, val)
          }
          setPostponingId(null)
          e.target.value = ''
        }}
      />

      {/* 완료한 할 일을 실제로 한 날짜로 옮기기 — 오늘 이전만 */}
      <input
        ref={donePickerRef}
        type="date"
        style={{ display: 'none' }}
        max={todayStr()}
        onChange={e => {
          const val = e.target.value
          if (val && redatingId && val <= todayStr()) {
            onMoveToDate(redatingId, val)
          }
          setRedatingId(null)
          e.target.value = ''
        }}
      />

      <input
        ref={weekMovePickerRef}
        type="date"
        style={{ display: 'none' }}
        onChange={e => {
          const val = e.target.value
          if (val && movingWeekId) {
            onMoveToWeek(movingWeekId, weekStartStr(val))
          }
          setMovingWeekId(null)
          e.target.value = ''
        }}
      />

      {mode === 'week' && (
        <div className="todo-week-picker">
          <button onClick={() => setAddWeek(w => addWeeks(w, -1))} aria-label="이전 주">◀</button>
          <button
            className="todo-week-picker-label"
            onClick={() => weekPickerRef.current?.showPicker()}
            title="날짜를 골라 그 주로 이동"
          >
            {weekLabel(addWeek)}
          </button>
          <button onClick={() => setAddWeek(w => addWeeks(w, 1))} aria-label="다음 주">▶</button>
          <input
            ref={weekPickerRef}
            type="date"
            style={{ display: 'none' }}
            value={addWeek}
            onChange={e => {
              if (e.target.value) setAddWeek(weekStartStr(e.target.value))
            }}
          />
        </div>
      )}

      {mode === 'event' && (
        <div className="todo-week-picker">
          <button
            onClick={() => setEventDate(d => addDays(d, -1))}
            disabled={eventDate <= todayStr()}
            aria-label="전날"
          >◀</button>
          <button
            className="todo-week-picker-label"
            onClick={() => eventPickerRef.current?.showPicker()}
            title="일정 날짜 고르기"
          >
            {eventDate === todayStr() ? `오늘 · ${formatShortDate(eventDate)}` : formatShortDate(eventDate)}
          </button>
          <button onClick={() => setEventDate(d => addDays(d, 1))} aria-label="다음날">▶</button>
          <input
            ref={eventPickerRef}
            type="date"
            style={{ display: 'none' }}
            value={eventDate}
            min={todayStr()}
            onChange={e => {
              if (e.target.value) setEventDate(e.target.value)
            }}
          />
        </div>
      )}

      <div className="todo-add-row">
        <button
          className={`todo-mode-toggle${mode === 'scheduled' ? ' active' : ''}`}
          onClick={() => datePickerRef.current?.showPicker()}
          title={mode === 'scheduled' ? scheduleDate : '날짜 지정'}
        >
          📅
        </button>
        <input
          ref={datePickerRef}
          type="date"
          style={{ display: 'none' }}
          value={scheduleDate}
          min={tomorrowStr()}
          onChange={e => {
            const val = e.target.value
            setScheduleDate(val)
            setMode(val ? 'scheduled' : 'today')
          }}
        />
        <button
          className={`todo-mode-toggle${mode === 'daily' ? ' active' : ''}`}
          onClick={() => setMode(m => m === 'daily' ? 'today' : 'daily')}
          title="매일 반복 할 일로 저장"
        >
          매일
        </button>
        <button
          className={`todo-mode-toggle${mode === 'week' ? ' active' : ''}`}
          onClick={() => {
            setMode(m => m === 'week' ? 'today' : 'week')
            setAddWeek(thisWeekStr())
          }}
          title="주간 할 일로 저장"
        >
          주간
        </button>
        <button
          className={`todo-mode-toggle${mode === 'event' ? ' active' : ''}`}
          onClick={() => {
            setMode(m => m === 'event' ? 'today' : 'event')
            setEventDate(todayStr())
          }}
          title="일정으로 저장"
        >
          일정
        </button>
        <input
          ref={inputRef}
          className="todo-add-input"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <button className="todo-add-btn" onClick={handleAdd}>+</button>
      </div>
    </div>
  )
}
