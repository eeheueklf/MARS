import { useState, useRef } from 'react'
import { Note } from '../types/note'
import { formatDate } from '../utils/date'

interface Props {
  notes: Note[]
  onAdd: (content: string) => void
  onRemove: (id: string) => void
  onTogglePin: (id: string) => void
}

export function MemoView({ notes, onAdd, onRemove, onTogglePin }: Props) {
  const [input, setInput] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const visible = notes
    .filter(n => !n.archived)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const pinned = visible.filter(n => n.pinned)
  const rest = visible.filter(n => !n.pinned)

  const handleSubmit = () => {
    const text = input.trim()
    if (!text) return
    onAdd(text)
    setInput('')
    textareaRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter 저장, Shift+Enter 줄바꿈 (한글 조합 중 Enter 는 무시)
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const row = (note: Note) => (
    <li key={note.id} className="memo-row">
      <div className="memo-row-text">{note.content || note.title}</div>
      <div className="memo-row-meta">
        <span>{formatDate(note.createdAt)}</span>
        <span className="memo-row-actions">
          <button onClick={() => onTogglePin(note.id)}>{note.pinned ? '고정 해제' : '고정'}</button>
          <button className="memo-row-del" onClick={() => onRemove(note.id)} title="삭제">삭제</button>
        </span>
      </div>
    </li>
  )

  return (
    <div className="memo-view">
      <div className="memo-scroll">
        {visible.length === 0 && <div className="memo-empty">메모가 없어요</div>}
        {pinned.length > 0 && (
          <>
            <div className="memo-section">고정됨</div>
            <ul className="memo-list">{pinned.map(row)}</ul>
          </>
        )}
        {rest.length > 0 && (
          <>
            {pinned.length > 0 && <div className="memo-section">메모</div>}
            <ul className="memo-list">{rest.map(row)}</ul>
          </>
        )}
      </div>

      <div className="side-add-row">
        <textarea
          ref={textareaRef}
          className="side-add-input"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="새 메모 ⏎"
          rows={1}
        />
        <button className="side-add-btn" onClick={handleSubmit} disabled={!input.trim()} title="추가 (Enter)">+</button>
      </div>
    </div>
  )
}
