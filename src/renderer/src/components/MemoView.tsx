import { useState, useRef } from 'react'
import { Note } from '../types/note'
import { formatDate } from '../utils/date'

interface Props {
  notes: Note[]
  onAdd: (content: string) => void
  onRemove: (id: string) => void
  onTogglePin: (id: string) => void
  onToTodo: (note: Note) => void
}

export function MemoView({ notes, onAdd, onRemove, onTogglePin, onToTodo }: Props) {
  const [input, setInput] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const visibleNotes = notes
    .filter(n => !n.archived)
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return b.createdAt.localeCompare(a.createdAt)
    })

  const handleSubmit = () => {
    const text = input.trim()
    if (!text) return
    onAdd(text)
    setInput('')
    textareaRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  return (
    <div className="memo-view">
      <div className="memo-input-wrap">
        <textarea
          ref={textareaRef}
          className="memo-textarea"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="지금 떠오른 생각을 적어요  (Enter로 저장)"
          rows={2}
        />
        <button className="memo-submit" onClick={handleSubmit} disabled={!input.trim()}>↑</button>
      </div>

      <ul className="memo-list">
        {visibleNotes.length === 0 && (
          <li className="memo-empty">아직 메모가 없어요</li>
        )}
        {visibleNotes.map(note => {
          const text = note.content || note.title || ''
          return (
            <li key={note.id} className="memo-card">
              <div className="memo-card-header">
                <span className="memo-card-time">{formatDate(note.createdAt)}</span>
                {note.pinned && <span className="memo-card-pin">📌</span>}
              </div>
              <div className="memo-card-content">{text}</div>
              <div className="memo-card-actions">
                <button className="memo-action-btn" onClick={() => onToTodo(note)}>→ 할 일</button>
                <button className="memo-action-btn" onClick={() => onTogglePin(note.id)}>
                  {note.pinned ? '고정 해제' : '고정'}
                </button>
                <button className="memo-action-btn memo-action-del" onClick={() => onRemove(note.id)}>삭제</button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
