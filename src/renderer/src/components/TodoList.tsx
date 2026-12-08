import { useState, useRef } from 'react'
import { Todo, TODO_DRAG_TYPE, eventColor } from '../types/todo'
import { formatShortDate, todayStr } from '../utils/date'

// 일정 앞의 점(캘린더 일정 색) + 시작 시각 — 누르면 캘린더가 그 날짜로 이동한다
function EventTimeButton({ ev, onOpen }: { ev: Todo; onOpen: (date: string) => void }) {
  return (
    <button
      className="todo-event-time"
      onClick={() => ev.date && onOpen(ev.date)}
      title="캘린더에서 보기"
    >
      <span className="todo-event-marker" style={{ background: eventColor(ev) }} />
      {ev.start && <span>{shortClock(ev.start)}</span>}
    </button>
  )
}

// '09:00' → '9:00' (캘린더와 같은 표기)
function shortClock(t: string): string {
  return `${Number(t.slice(0, 2))}:${t.slice(3, 5)}`
}

// '2026-11-06' → '11/6'
function shortDate(d: string): string {
  return `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`
}

type AddMode = 'today' | 'daily'

interface AddOptions {
  date?: string
  repeat?: 'daily'
  parentId?: string
  kind?: 'task' | 'event'
}

interface Props {
  todayTodos: Todo[]
  upcomingEvents: Todo[]
  overdueTodos: Todo[]
  scheduledTodos: Todo[]
  onToggle: (id: string) => void
  onRemove: (id: string) => void
  onAdd: (text: string, options?: AddOptions) => void
  onMoveToToday: (id: string) => void
  onMoveToDate: (id: string, date: string) => void
  getChildren: (parentId: string) => Todo[]
  onMoveTodo: (dragId: string, targetId: string, position: 'before' | 'after') => void
  onUpdate: (id: string, text: string) => void
  onSkip: (id: string) => void
  onOpenDate: (date: string) => void
}

type DropTarget = { id: string; position: 'before' | 'after' } | null

export function TodoList({
  todayTodos, upcomingEvents,
  overdueTodos, scheduledTodos,
  onToggle, onRemove, onAdd, onMoveToToday, onMoveToDate,
  getChildren, onMoveTodo, onUpdate, onSkip, onOpenDate,
}: Props) {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<AddMode>('today')
  const [addingChildOf, setAddingChildOf] = useState<string | null>(null)
  const [childInput, setChildInput] = useState('')
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget>(null)
  const draggedIdRef = useRef<string | null>(null)
  const dropTargetRef = useRef<DropTarget>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set())
  const inputRef = useRef<HTMLInputElement>(null)
  const [redatingId, setRedatingId] = useState<string | null>(null)
  const donePickerRef = useRef<HTMLInputElement>(null)

  const toggleCollapse = (id: string) =>
    setCollapsedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })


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
    // 날짜 지정·일정은 캘린더에서 (칸 클릭 / 끌어다 놓기)
    onAdd(text, mode === 'daily' ? { repeat: 'daily' } : undefined)
    setInput('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleAdd()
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
    e.dataTransfer.setData(TODO_DRAG_TYPE, id)  // 캘린더에 놓기용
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
    setDraggedId(null)
    setDropTarget(null)
  }

  const dropClass = (id: string) => {
    if (dropTarget?.id !== id) return ''
    return dropTarget.position === 'before' ? ' drop-before' : ' drop-after'
  }
  const draggingClass = (id: string) => (draggedId === id ? ' dragging' : '')

  const rootToday = todayTodos.filter(t => !t.parentId)

  // 지난 날짜의 안 끝낸 할 일 — 오늘 목록 맨 위에 원래 날짜를 붙여 보여 준다 (오래된 것부터)
  const overdueRoots = overdueTodos
    .filter(t => !t.parentId)
    .sort((a, b) => a.date!.localeCompare(b.date!))

  // 다음에 — 오늘 다음으로 가장 가까운 날 하나만, 그날의 할 일·일정 전부
  const rootScheduled = scheduledTodos.filter(t => !t.parentId)
  const nextDate = [...rootScheduled, ...upcomingEvents]
    .map(t => t.date!)
    .reduce<string | null>((min, d) => (min === null || d < min ? d : min), null)
  const upcomingByDate = [...rootScheduled, ...upcomingEvents]
    .filter(t => t.date === nextDate)
    .reduce<Record<string, Todo[]>>((acc, t) => {
      const d = t.date!
      if (!acc[d]) acc[d] = []
      acc[d].push(t)
      return acc
    }, {})

  const upcomingDateKeys = Object.keys(upcomingByDate).sort((a, b) => a.localeCompare(b))

  const placeholder = mode === 'daily' ? '매일 반복할 일 ⏎' : '새 할 일 ⏎'

  const canHaveChildren = (t: Todo) => t.repeat !== 'daily' && !t.parentId

  return (
    <div className="todo-view">
      <div className="todo-today">
        <div className="todo-today-header">
          <span>오늘 할 일</span>
        </div>
        <ul className="todo-today-list">
          {overdueRoots.map(t => (
            <li key={t.id} className="todo-parent-block">
              <div
                className={`todo-item todo-item-overdue${draggingClass(t.id)}`}
                draggable
                onDragStart={e => handleDragStart(e, t.id)}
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
                <span className="todo-item-text">{t.text}</span>
                <span className="todo-overdue-tag" title={formatShortDate(t.date!)}>{shortDate(t.date!)}</span>
                <button className="todo-move-btn" onClick={() => onMoveToToday(t.id)}>오늘로</button>
                <button className="todo-skip-btn" onClick={() => onSkip(t.id)} title="안 한 상태로 넘기기">넘기기</button>
                <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
              </div>
            </li>
          ))}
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
                  {t.start && <span className="todo-time-tag" title="캘린더에 잡힌 시간">{shortClock(t.start)}</span>}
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
                  {t.repeat !== 'daily' && t.done && (
                    <button
                      className="todo-postpone-btn"
                      title="한 날짜 바꾸기"
                      onClick={() => {
                        setRedatingId(t.id)
                        donePickerRef.current?.showPicker()
                      }}
                    >📅</button>
                  )}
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
          {rootToday.length === 0 && overdueRoots.length === 0 && (
            <li className="todo-empty">오늘 할 일이 없어요</li>
          )}

          {upcomingDateKeys.length > 0 && (
            <li className="todo-later">
              <div className="todo-later-header">다음에</div>
              {upcomingDateKeys.map(d => {
                const items = upcomingByDate[d]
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
                            <EventTimeButton ev={t} onOpen={onOpenDate} />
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
            </li>
          )}
        </ul>
      </div>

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

      <div className="side-add-row">
        <button
          className={`side-add-toggle${mode === 'daily' ? ' active' : ''}`}
          onClick={() => setMode(m => m === 'daily' ? 'today' : 'daily')}
          title="매일 반복 할 일로 저장"
        >
          매일
        </button>
        <input
          ref={inputRef}
          className="side-add-input"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <button className="side-add-btn" onClick={handleAdd} disabled={!input.trim()} title="추가 (Enter)">+</button>
      </div>
    </div>
  )
}
