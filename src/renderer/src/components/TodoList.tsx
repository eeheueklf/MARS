import { useState, useRef } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { Planet } from './Planet'
import { Todo, TODO_DRAG_TYPE, eventColor } from '../types/todo'
import { addDays, formatShortDate, todayStr } from '../utils/date'
import { VIEW_ONLY } from '../hooks/useRecords'

// 일정 앞의 점(캘린더 일정 색) — 누르면 캘린더가 그 날짜로 이동한다
function EventTimeButton({ ev, onOpen }: { ev: Todo; onOpen: (date: string) => void }) {
  return (
    <button
      className="todo-event-time"
      onClick={() => ev.date && onOpen(ev.date)}
      title={L.todo.showInCalendar}
    >
      <span className="todo-event-marker" style={{ background: eventColor(ev) }} />
    </button>
  )
}


// 하위 할 일의 남은 개수 — 고리는 끝낸 만큼 차오른다
function ChildRing({ items }: { items: Todo[] }) {
  const left = items.filter(c => !c.done).length
  const label = L.todo.childrenLeft(left)
  return (
    <span className="todo-ring" role="img" aria-label={label} title={label}>
      <svg viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7.75" />
        <circle cx="9" cy="9" r="7.75" className="done" pathLength={100} strokeDasharray={`${100 * (1 - left / items.length)} 100`} />
      </svg>
      {left}
    </span>
  )
}

const BITS = Array.from({ length: 8 }, (_, i) => i)  // 체크할 때 튀는 방울

const LATER_DAYS = 30  // '다음에'를 펼쳤을 때 며칠 뒤까지

type AddMode = 'today' | 'daily'

interface AddOptions {
  repeat?: 'daily'
  parentId?: string
}

interface Props {
  todayTodos: Todo[]
  upcomingEvents: Todo[]
  scheduledTodos: Todo[]
  overdueTodos: Todo[]
  onMoveToToday: (ids: string[]) => void
  onToggle: (id: string) => void
  onRemove: (id: string) => void
  onAdd: (text: string, options?: AddOptions) => void
  getChildren: (parentId: string) => Todo[]
  onMoveTodo: (dragId: string, targetId: string, position: 'before' | 'after') => void
  onUpdate: (id: string, text: string) => void
  onOpenDate: (date: string) => void
}

type DropTarget = { id: string; position: 'before' | 'after' } | null

export function TodoList({
  todayTodos, upcomingEvents,
  scheduledTodos, overdueTodos, onMoveToToday,
  onToggle, onRemove, onAdd,
  getChildren, onMoveTodo, onUpdate, onOpenDate,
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

  // 방금 체크한 할 일 — 그 칸에서만 방울이 튄다 (n 이 바뀌면 처음부터 다시)
  const [popped, setPopped] = useState({ id: '', n: 0 })

  const [overdueOpen, setOverdueOpen] = useState(false)
  const [laterOpen, setLaterOpen] = useState(false)

  const toggleCollapse = (id: string) =>
    setCollapsedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })


  const startEdit = (id: string, currentText: string) => {
    if (VIEW_ONLY) return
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

  // 다음에 — 오늘 다음으로 가장 가까운 날의 할 일·일정 전부. 펼치면 그 뒤 한 달 안의 것까지
  const rootScheduled = scheduledTodos.filter(t => !t.parentId)
  const nextDate = [...rootScheduled, ...upcomingEvents]
    .map(t => t.date!)
    .reduce<string | null>((min, d) => (min === null || d < min ? d : min), null)
  const laterEnd = addDays(todayStr(), LATER_DAYS)
  const soon = [...rootScheduled, ...upcomingEvents].filter(t => t.date === nextDate || t.date! <= laterEnd)
  const laterCount = soon.filter(t => t.date !== nextDate).length
  const upcomingByDate = soon
    .filter(t => laterOpen || t.date === nextDate)
    .reduce<Record<string, Todo[]>>((acc, t) => {
      const d = t.date!
      if (!acc[d]) acc[d] = []
      acc[d].push(t)
      return acc
    }, {})

  const upcomingDateKeys = Object.keys(upcomingByDate).sort((a, b) => a.localeCompare(b))

  const placeholder = mode === 'daily' ? L.todo.dailyPlaceholder : L.todo.placeholder

  const canHaveChildren = (t: Todo) => t.repeat !== 'daily' && !t.parentId

  // ── 줄마다 되풀이되는 조각 ──

  // 끌어서 순서 바꾸기 — 고치는 중인 줄은 끌리지 않는다
  const dragProps = (id: string) => ({
    draggable: editingId !== id,
    onDragStart: (e: React.DragEvent) => handleDragStart(e, id),
    onDragOver: (e: React.DragEvent) => handleDragOver(e, id),
    onDragLeave: handleDragLeave,
    onDrop: (e: React.DragEvent) => handleDrop(e, id),
    onDragEnd: handleDragEnd,
  })
  const rowState = (id: string) => `${dropClass(id)}${draggingClass(id)}`

  // 제목 — 두 번 누르면 그 자리에서 고친다
  const title = (t: Todo, className: string) => editingId === t.id ? (
    <input
      className={`${className} todo-inline-edit`}
      value={editText}
      onChange={e => setEditText(e.target.value)}
      onKeyDown={handleEditKeyDown}
      onBlur={commitEdit}
      autoFocus
      onClick={e => e.stopPropagation()}
    />
  ) : (
    <span className={className} onDoubleClick={() => startEdit(t.id, t.text)}>{t.text}</span>
  )

  const check = (t: Todo) => (
    <label className="check-round" onClick={e => e.stopPropagation()}>
      <input type="checkbox" checked={t.done} onChange={() => { setPopped(p => ({ id: t.done ? '' : t.id, n: p.n + 1 })); onToggle(t.id) }} />
      <span className="check-round-box">
        <svg className="check-round-mark" viewBox="0 0 16 16" aria-hidden="true">
          <polyline points="4,8.5 7,11.5 12,5" pathLength={100} />
        </svg>
      </span>
      {popped.id === t.id && t.done && (
        <span key={popped.n} className="check-burst" aria-hidden="true">
          {BITS.map(i => <span key={i} style={{ '--turn': `${i * 45}deg` } as React.CSSProperties} />)}
        </span>
      )}
    </label>
  )

  // 하위 할 일 접기·펴기
  const collapse = (id: string) => (
    <button className="todo-collapse-btn" onClick={e => { e.stopPropagation(); toggleCollapse(id) }}>
      <Icon name={collapsedIds.has(id) ? 'right' : 'down'} size={14} />
    </button>
  )

  const del = (id: string) => <button className="todo-del-btn" onClick={() => onRemove(id)} title={L.common.delete} aria-label={L.common.delete}><Icon name="close" size={14} /></button>

  return (
    <div className="todo-view">
      <div className="todo-today">
        <div className="todo-today-header">
          <span>{L.todo.todayTodos}</span>
        </div>
        <ul className="todo-today-list">
          {overdueTodos.length > 0 && (
            <li className="todo-overdue">
              <div className="todo-overdue-head">
                <button className="todo-fold" onClick={() => setOverdueOpen(!overdueOpen)} aria-expanded={overdueOpen}>
                  <Icon name={overdueOpen ? 'down' : 'right'} size={12} />
                  {L.todo.overdue(overdueTodos.length, overdueTodos.every(t => t.date === addDays(todayStr(), -1)))}
                </button>
                {!VIEW_ONLY && <button className="todo-fold" onClick={() => onMoveToToday(overdueTodos.map(t => t.id))}>{L.todo.allToToday}</button>}
              </div>
              {overdueOpen && overdueTodos.map(t => (
                <div key={t.id} className="todo-item">
                  {check(t)}
                  {title(t, 'todo-item-text')}
                  <span className="todo-overdue-date">{formatShortDate(t.date!)}</span>
                  {!VIEW_ONLY && <button className="todo-fold" onClick={() => onMoveToToday([t.id])}>{L.todo.toToday}</button>}
                  {del(t.id)}
                </div>
              ))}
            </li>
          )}
          {rootToday.map(t => {
            const children = getChildren(t.id)
            return (
              <li key={t.id} className="todo-parent-block">
                <div className={`todo-item${t.done ? ' done' : ''}${rowState(t.id)}`} {...dragProps(t.id)}>
                  {/* 하위 할 일이 있으면 체크 대신 접기 */}
                  {children.length > 0 ? collapse(t.id) : check(t)}
                  {title(t, 'todo-item-text')}
                  {children.length > 0 && <ChildRing items={children} />}
                  {t.repeat === 'daily' && <span className="todo-repeat-badge" title={L.todo.repeatsDaily}><Icon name="repeat" size={12} /></span>}
                  {canHaveChildren(t) && (
                    <button
                      className="todo-add-child-btn"
                      onClick={() => {
                        setAddingChildOf(t.id)
                        setChildInput('')
                      }}
                      title={L.todo.addChild}
                      aria-label={L.todo.addChild}
                    ><Icon name="plus" size={14} /></button>
                  )}
                  {del(t.id)}
                </div>

                {!collapsedIds.has(t.id) && children.map(c => (
                  <div key={c.id} className={`todo-item todo-child-row${c.done ? ' done' : ''}${rowState(c.id)}`} {...dragProps(c.id)}>
                    {check(c)}
                    {title(c, 'todo-item-text')}
                    {del(c.id)}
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
                      placeholder={L.todo.childPlaceholder}
                      autoFocus
                    />
                  </div>
                )}
              </li>
            )
          })}
          {rootToday.length === 0 && (
            <li className="todo-empty"><Planet mood="nap" size={64} />{L.todo.empty}<div className="empty-hint">{L.todo.emptyHint}</div></li>
          )}

          {upcomingDateKeys.length > 0 && (
            <li className="todo-later">
              <div className="todo-later-header">{L.todo.later}</div>
              {upcomingDateKeys.map(d => (
                <div key={d} className="todo-later-date-group">
                  <div className="todo-later-date-label">{formatShortDate(d)}</div>
                  {upcomingByDate[d].map(t => {
                    if (t.kind === 'event') {
                      return (
                        <div key={t.id} className={`todo-later-item${rowState(t.id)}`} {...dragProps(t.id)}>
                          <EventTimeButton ev={t} onOpen={onOpenDate} />
                          {title(t, 'todo-later-text')}
                          {del(t.id)}
                        </div>
                      )
                    }
                    const children = getChildren(t.id)
                    return (
                      <div key={t.id}>
                        <div className={`todo-later-item${rowState(t.id)}`} {...dragProps(t.id)}>
                          {children.length > 0 && collapse(t.id)}
                          {title(t, 'todo-later-text')}
                          {del(t.id)}
                        </div>
                        {!collapsedIds.has(t.id) && children.map(c => (
                          <div key={c.id} className={`todo-later-item todo-child-row${rowState(c.id)}`} {...dragProps(c.id)}>
                            {title(c, 'todo-later-text')}
                            {del(c.id)}
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>
              ))}
              {laterCount > 0 && (
                <button className="todo-fold" onClick={() => setLaterOpen(!laterOpen)} aria-expanded={laterOpen}>
                  <Icon name={laterOpen ? 'down' : 'right'} size={12} />{laterOpen ? L.todo.laterFold : L.todo.laterMore(laterCount)}
                </button>
              )}
            </li>
          )}
        </ul>
      </div>

      <div className="side-add-row">
        <button
          className={`side-add-toggle${mode === 'daily' ? ' active' : ''}`}
          onClick={() => setMode(m => m === 'daily' ? 'today' : 'daily')}
          title={L.todo.saveAsDaily}
        >
          {L.todo.daily}
        </button>
        <input
          className="side-add-input"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
        />
        <button className="side-add-btn" onClick={handleAdd} disabled={!input.trim()} title={L.common.add} aria-label={L.common.add}><Icon name="plus" /></button>
      </div>
    </div>
  )
}
