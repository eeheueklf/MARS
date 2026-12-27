import { useState, useRef } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { RepeatPop, ruleLabel } from './RepeatPop'
import { GoalButton, GoalPop, type GoalLink } from './GoalPop'
import type { Goal } from '../types/goal'
import { Todo, type TodoRepeat, TODO_DRAG_TYPE } from '../types/todo'
import { type AddOptions, repeatOf } from '../hooks/todoOps'
import { addDays, formatShortDate, todayStr } from '../utils/date'
import { VIEW_ONLY } from '../hooks/useRecords'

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

interface Props {
  todayTodos: Todo[]
  overdueTodos: Todo[]
  onMoveToToday: (ids: string[]) => void
  onToggle: (id: string) => void
  onRemove: (id: string) => void
  onAdd: (text: string, options?: AddOptions) => void
  getChildren: (parentId: string) => Todo[]
  onMoveTodo: (dragId: string, targetId: string, position: 'before' | 'after') => void
  onUpdate: (id: string, text: string) => void
  onRule: (todo: Todo, rule: TodoRepeat) => void
  goals: Goal[]   // 이을 로드맵 목표 — 없으면 깃발을 그리지 않는다
  onGoal: (id: string, link: GoalLink) => void
  onAllRepeats: () => void  // 설정의 반복 관리 열기
}

type DropTarget = { id: string; position: 'before' | 'after' } | null

export function TodoList({
  todayTodos, overdueTodos, onMoveToToday,
  onToggle, onRemove, onAdd,
  getChildren, onMoveTodo, onUpdate, onRule, goals, onGoal, onAllRepeats,
}: Props) {
  const [goalPop, setGoalPop] = useState<{ opener: HTMLElement; id: string } | null>(null)
  const linking = goalPop && todayTodos.find(t => t.id === goalPop.id)
  // 이미 만든 할 일의 반복 고치기 — 닫을 때 한 번에 바꾼다 (고르는 도중에 오늘 차례가 아니게 되어도 줄이 사라지지 않게)
  const [editing, setEditing] = useState<{ todo: Todo; opener: HTMLElement; rule: TodoRepeat } | null>(null)
  const editingRef = useRef(editing)
  editingRef.current = editing
  const closeEditing = () => {
    const e = editingRef.current
    setEditing(null)
    if (!e || JSON.stringify(e.rule) === JSON.stringify(repeatOf(e.todo))) return
    onRule(e.todo, e.rule)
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
    <>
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
                {goals.length > 0 && !VIEW_ONLY && (
                  <GoalButton className="todo-goal-btn" size={12} goals={goals} link={t} open={goalPop?.id === t.id} onClick={opener => setGoalPop(goalPop?.id === t.id ? null : { opener, id: t.id })} />
                )}
                {children.length > 0 && <ChildRing items={children} />}
                {t.repeat && (
                  <button
                    className="todo-repeat-badge"
                    disabled={VIEW_ONLY}
                    onClick={e => editing ? closeEditing() : setEditing({ todo: t, opener: e.currentTarget, rule: repeatOf(t)! })}
                    aria-expanded={editing?.todo.id === t.id}
                    title={ruleLabel(repeatOf(t)!)}
                    aria-label={`${L.todo.repeat}: ${ruleLabel(repeatOf(t)!)}`}
                  ><Icon name="repeat" size={12} /><span>{ruleLabel(repeatOf(t)!)}</span></button>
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
      </ul>
      {goalPop && linking && (
        <GoalPop
          opener={goalPop.opener}
          goals={goals}
          link={linking}
          countable
          onChange={next => onGoal(goalPop.id, next)}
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
    </>
  )
}
