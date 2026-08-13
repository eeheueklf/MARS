import { useState, useRef } from 'react'
import { Todo } from '../types/todo'
import { formatShortDate } from '../utils/date'

type AddMode = 'today' | 'later' | 'daily'

interface AddOptions {
  later?: boolean
  repeat?: 'daily'
}

interface Props {
  todayTodos: Todo[]
  overdueTodos: Todo[]
  laterTodos: Todo[]
  onToggle: (id: string) => void
  onRemove: (id: string) => void
  onAdd: (text: string, options?: AddOptions) => void
  onMoveToToday: (id: string) => void
}

export function TodoList({ todayTodos, overdueTodos, laterTodos, onToggle, onRemove, onAdd, onMoveToToday }: Props) {
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<AddMode>('today')
  const [editingId, setEditingId] = useState<string | null>(null)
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

  const overdueByDate = overdueTodos.reduce<Record<string, Todo[]>>((acc, t) => {
    const d = t.date!
    if (!acc[d]) acc[d] = []
    acc[d].push(t)
    return acc
  }, {})

  const placeholder =
    mode === 'later' ? '다음에 할 일 (Enter)'
    : mode === 'daily' ? '매일 반복할 일 (Enter)'
    : '새 할 일 추가 (Enter)'

  return (
    <div className="todo-view">
      {overdueTodos.length > 0 && (
        <div className="todo-overdue">
          <div className="todo-overdue-header">OVERDUE</div>
          {Object.entries(overdueByDate)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([d, todos]) => (
              <div key={d} className="todo-overdue-group">
                <div className="todo-overdue-date">{formatShortDate(d)}</div>
                {todos.map(t => (
                  <div key={t.id} className="todo-overdue-item">
                    <span className="todo-overdue-text">{t.text}</span>
                    <button className="todo-move-btn" onClick={() => onMoveToToday(t.id)}>
                      오늘로
                    </button>
                    <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                  </div>
                ))}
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
          {todayTodos.map(t => (
            <li
              key={t.id}
              className={`todo-item${t.done ? ' done' : ''}`}
              onDoubleClick={() => setEditingId(editingId === t.id ? null : t.id)}
            >
              <input type="checkbox" checked={t.done} onChange={() => onToggle(t.id)} />
              <span className="todo-item-text">{t.text}</span>
              {t.repeat === 'daily' && <span className="todo-repeat-badge" title="매일 반복">↻</span>}
              <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
            </li>
          ))}
          {todayTodos.length === 0 && (
            <li className="todo-empty">오늘 할 일이 없어요</li>
          )}

          {laterTodos.length > 0 && (
            <li className="todo-later">
              <div className="todo-later-header">다음에</div>
              {laterTodos.map(t => (
                <div key={t.id} className="todo-later-item">
                  <span className="todo-later-text">{t.text}</span>
                  <button className="todo-move-btn" onClick={() => onMoveToToday(t.id)}>
                    오늘로
                  </button>
                  <button className="todo-del-btn" onClick={() => onRemove(t.id)}>×</button>
                </div>
              ))}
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
