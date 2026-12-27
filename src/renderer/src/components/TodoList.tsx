import { useEffect, useState, useRef } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { RepeatPop } from './RepeatPop'
import { GoalPop, type GoalLink } from './GoalPop'
import { linkOf } from '../calendar/roadmap'
import type { Goal } from '../types/goal'
import { Todo, type TodoRepeat, TODO_DRAG_TYPE, eventColor } from '../types/todo'
import { type AddOptions, isRepeatDay, nextRepeatDay, repeatOf, weekdaysOf } from '../hooks/todoOps'
import { repeatLabel } from '../calendar/model'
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

const NOTICE_MS = 5000

const ruleLabel = (r: TodoRepeat, short = false) => repeatLabel(r.every, r.every === 'week' ? weekdaysOf(r) : undefined, short)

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
  onRule: (id: string, rule: TodoRepeat) => void
  goals: Goal[]   // 이을 로드맵 목표 — 없으면 깃발을 그리지 않는다
  onGoal: (id: string, link: GoalLink) => void
  onAllRepeats: () => void  // 설정의 반복 관리 열기
}

type DropTarget = { id: string; position: 'before' | 'after' } | null

export function TodoList({
  todayTodos, upcomingEvents,
  scheduledTodos, overdueTodos, onMoveToToday,
  onToggle, onRemove, onAdd,
  getChildren, onMoveTodo, onUpdate, onOpenDate, onRule, goals, onGoal, onAllRepeats,
}: Props) {
  const [input, setInput] = useState('')
  const [rule, setRule] = useState<TodoRepeat>()  // 적고 있는 할 일의 반복
  const [rulePop, setRulePop] = useState<HTMLElement | null>(null)  // 그 반복을 고르는 칸을 연 버튼
  const [link, setLink] = useState<GoalLink>({})  // 적고 있는 할 일을 이을 목표
  const [goalPop, setGoalPop] = useState<{ opener: HTMLElement; id?: string } | null>(null)  // id 가 없으면 적고 있는 할 일
  const goalOf = (t: GoalLink) => goals.find(g => linkOf(g) === t.goal)
  const linking = goalPop?.id ? todayTodos.find(t => t.id === goalPop.id) : link
  const goalButton = (className: string, size: number, t: GoalLink, id?: string) => {
    const goal = goalOf(t)
    const label = goal ? `${L.roadmap.goal}: ${goal.name}` : L.roadmap.pick
    return (
      <button
        className={`${className}${goal ? ' linked' : ''}`}
        style={goal && { color: `var(--goal-${goal.area})` }}
        onClick={e => setGoalPop(goalPop && goalPop.id === id ? null : { opener: e.currentTarget, id })}
        aria-expanded={!!goalPop && goalPop.id === id}
        title={label}
        aria-label={label}
      ><Icon name="flag" size={size} /></button>
    )
  }
  // 이미 만든 할 일의 반복 고치기 — 닫을 때 한 번에 바꾼다 (고르는 도중에 오늘 차례가 아니게 되어도 줄이 사라지지 않게)
  const [editing, setEditing] = useState<{ todo: Todo; opener: HTMLElement; rule: TodoRepeat } | null>(null)
  const editingRef = useRef(editing)
  editingRef.current = editing
  // 오늘 목록에 안 나오는 반복을 만들었을 때 언제부터 나오는지 잠깐 알린다
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(id)
  }, [notice])
  const tellStart = (name: string, r: TodoRepeat) => {
    const day = isRepeatDay(r, todayStr()) ? undefined : nextRepeatDay(r, todayStr())
    setNotice(day ? L.todo.startsLater(name, formatShortDate(day)) : '')
  }
  const closeEditing = () => {
    const e = editingRef.current
    setEditing(null)
    if (!e || JSON.stringify(e.rule) === JSON.stringify(repeatOf(e.todo))) return
    onRule(e.todo.id, e.rule)
    tellStart(e.todo.text, e.rule)
  }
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
    onAdd(text, { repeat: rule, ...link })
    if (rule) tellStart(text, rule)
    setInput('')
    setRule(undefined)
    setRulePop(null)
    setLink({})
    setGoalPop(null)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleAdd()
  }

  // Enter 로 이어 적고, 빈 칸에서 Enter 를 누르거나 칸을 떠나면 닫는다
  const submitChild = (parentId: string, more: boolean) => {
    const text = childInput.trim()
    if (text) onAdd(text, { parentId })
    setChildInput('')
    if (!text || !more) setAddingChildOf(null)
  }

  const handleChildKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, parentId: string) => {
    if (e.nativeEvent.isComposing) return  // 한글을 조합하는 중의 Enter
    if (e.key === 'Enter') submitChild(parentId, true)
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

  const canHaveChildren = (t: Todo) => !t.repeat && !t.parentId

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
                  {goals.length > 0 && !VIEW_ONLY && goalButton('todo-goal-btn', 12, t, t.id)}
                  {children.length > 0 && <ChildRing items={children} />}
                  {t.repeat && (
                    <button
                      className="todo-repeat-badge"
                      disabled={VIEW_ONLY}
                      onClick={e => editing ? closeEditing() : setEditing({ todo: t, opener: e.currentTarget, rule: repeatOf(t)! })}
                      aria-expanded={editing?.todo.id === t.id}
                      title={ruleLabel(repeatOf(t)!)}
                      aria-label={`${L.todo.repeat}: ${ruleLabel(repeatOf(t)!)}`}
                    ><Icon name="repeat" size={12} /></button>
                  )}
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
                      className="cal-items-input cal-items-new"
                      value={childInput}
                      onChange={e => setChildInput(e.target.value)}
                      onKeyDown={e => handleChildKeyDown(e, t.id)}
                      onBlur={() => submitChild(t.id, false)}
                      placeholder={L.todo.childPlaceholder}
                      aria-label={L.todo.childPlaceholder}
                      autoFocus
                    />
                  </div>
                )}
              </li>
            )
          })}
          {rootToday.length === 0 && (
            <li className="todo-empty">{L.todo.empty}<div className="empty-hint">{L.todo.emptyHint}</div></li>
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

      {notice && <div className="todo-notice" role="status">{notice}</div>}
      <div className="side-add-row">
        <div className="todo-add">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={L.todo.placeholder}
          />
          <button
            className={`todo-add-repeat${rule || rulePop ? ' active' : ''}`}
            onClick={e => setRulePop(rulePop ? null : e.currentTarget)}
            aria-expanded={!!rulePop}
            title={rule ? ruleLabel(rule) : L.todo.repeat}
            aria-label={rule ? `${L.todo.repeat}: ${ruleLabel(rule)}` : L.todo.repeat}
          ><Icon name="repeat" size={14} />{rule && <span>{ruleLabel(rule, true)}</span>}</button>
          {goals.length > 0 && goalButton('todo-add-repeat', 14, link)}
          {input.trim() && <button className="todo-add-btn" onClick={handleAdd} title={L.common.add} aria-label={L.common.add}><Icon name="plus" /></button>}
        </div>
      </div>
      {rulePop && <RepeatPop opener={rulePop} rule={rule} today={todayStr()} optional onChange={setRule} onClose={() => setRulePop(null)} />}
      {goalPop && linking && (
        <GoalPop
          opener={goalPop.opener}
          goals={goals}
          link={linking}
          countable
          onChange={next => goalPop.id ? onGoal(goalPop.id, next) : setLink(next)}
          onClose={() => setGoalPop(null)}
        />
      )}
      {editing && (
        <RepeatPop
          opener={editing.opener}
          rule={editing.rule}
          today={todayStr()}
          onChange={r => r && setEditing({ ...editing, rule: r })}
          onAll={() => { closeEditing(); onAllRepeats() }}
          onClose={closeEditing}
        />
      )}
    </div>
  )
}
