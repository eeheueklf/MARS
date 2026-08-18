import { useState, useRef } from 'react'
import { Todo } from '../types/todo'
import { formatShortDate } from '../utils/date'

type AddMode = 'today' | 'later' | 'daily'

interface AddOptions {
  later?: boolean
  repeat?: 'daily'
  parentId?: string
}

interface Props {
  todayTodos: Todo[]
  overdueTodos: Todo[]
  laterTodos: Todo[]
  onToggle: (id: string) => void
  onRemove: (id: string) => void
  onAdd: (text: string, options?: AddOptions) => void
  onMoveToToday: (id: string) => void
  getChildren: (parentId: string) => Todo[]
  onMoveTodo: (dragId: string, targetId: string, position: 'before' | 'after') => void
}

type DropTarget = { id: string; position: 'before' | 'after' } | null

export function TodoList({
  todayTodos, overdueTodos, laterTodos,
  onToggle, onRemove, onAdd, onMoveToToday,
  getChildren, onMoveTodo,
}: Props) {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<AddMode>('today')
  const [addingChildOf, setAddingChildOf] = useState<string | null>(null)
  const [childInput, setChildInput] = useState('')
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const done = todayTodos.filter(t => t.done).length
  const total = todayTodos.length

  const handleAdd = () => {
    const text = input.trim()
    if (!text) return
    const options: AddOptions | undefined =
      mode === 'later' ? { later: true }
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
    setDraggedId(id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', id)
  }

  const handleDragOver = (e: React.DragEvent, id: string) => {
    if (!draggedId || draggedId === id) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const midY = rect.top + rect.height / 2
    const position: 'before' | 'after' = e.clientY < midY ? 'before' : 'after'
    if (dropTarget?.id !== id || dropTarget.position !== position) {
      setDropTarget({ id, position })
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    const related = e.relatedTarget as Node | null
    if (related && (e.currentTarget as HTMLElement).contains(related)) return
    setDropTarget(null)
  }

  const handleDrop = (e: React.DragEvent, id: string) => {
    e.preventDefault()
    if (draggedId && draggedId !== id && dropTarget?.id === id) {
      onMoveTodo(draggedId, id, dropTarget.position)
    }
    setDraggedId(null)
    setDropTarget(null)
  }

  const handleDragEnd = () => {
    setDraggedId(null)
    setDropTarget(null)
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

  const rootLater = laterTodos.filter(t => !t.parentId)

  const placeholder =
    mode === 'later' ? '다음에 할 일 (Enter)'
    : mode === 'daily' ? '매일 반복할 일 (Enter)'
    : '새 할 일 추가 (Enter)'

  const canHaveChildren = (t: Todo) => t.repeat !== 'daily' && !t.parentId

  return (
    <div className="todo-view">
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
                  draggable
                  onDragStart={e => handleDragStart(e, t.id)}
                  onDragOver={e => handleDragOver(e, t.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={e => handleDrop(e, t.id)}
                  onDragEnd={handleDragEnd}
                >
                  <label className="check-round" onClick={e => e.stopPropagation()}>
                    <input type="checkbox" checked={t.done} onChange={() => onToggle(t.id)} />
                    <span className="check-round-box">
                      <svg className="check-round-mark" viewBox="0 0 16 16" aria-hidden="true">
                        <polyline points="4,8.5 7,11.5 12,5" pathLength={100} />
                      </svg>
                    </span>
                  </label>
                  <span className="todo-item-text">{t.text}</span>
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
                  <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                </div>

                {children.map(c => (
                  <div
                    key={c.id}
                    className={`todo-item todo-child-row${c.done ? ' done' : ''}${dropClass(c.id)}${draggingClass(c.id)}`}
                    draggable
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
                    <span className="todo-item-text">{c.text}</span>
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

          {rootLater.length > 0 && (
            <li className="todo-later">
              <div className="todo-later-header">다음에</div>
              {rootLater.map(t => {
                const children = getChildren(t.id)
                return (
                  <div key={t.id}>
                    <div
                      className={`todo-later-item${dropClass(t.id)}${draggingClass(t.id)}`}
                      draggable
                      onDragStart={e => handleDragStart(e, t.id)}
                      onDragOver={e => handleDragOver(e, t.id)}
                      onDragLeave={handleDragLeave}
                      onDrop={e => handleDrop(e, t.id)}
                      onDragEnd={handleDragEnd}
                    >
                      <span className="todo-later-text">{t.text}</span>
                      <button className="todo-move-btn" onClick={() => onMoveToToday(t.id)}>
                        오늘로
                      </button>
                      <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                    </div>
                    {children.map(c => (
                      <div
                        key={c.id}
                        className={`todo-later-item todo-child-row${dropClass(c.id)}${draggingClass(c.id)}`}
                        draggable
                        onDragStart={e => handleDragStart(e, c.id)}
                        onDragOver={e => handleDragOver(e, c.id)}
                        onDragLeave={handleDragLeave}
                        onDrop={e => handleDrop(e, c.id)}
                        onDragEnd={handleDragEnd}
                      >
                        <span className="todo-later-text">{c.text}</span>
                        <button className="todo-del-btn" onClick={() => onRemove(c.id)}>×</button>
                      </div>
                    ))}
                  </div>
                )
              })}
            </li>
          )}
        </ul>
      </div>

      <div className="todo-add-row">
        <button
          className={`todo-mode-toggle${mode === 'later' ? ' active' : ''}`}
          onClick={() => setMode(m => m === 'later' ? 'today' : 'later')}
          title="다음에 할 일로 저장"
        >
          다음에
        </button>
        <button
          className={`todo-mode-toggle${mode === 'daily' ? ' active' : ''}`}
          onClick={() => setMode(m => m === 'daily' ? 'today' : 'daily')}
          title="매일 반복 할 일로 저장"
        >
          매일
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
