import { useEffect, useState, useRef } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { Note } from '../types/note'
import { formatDate } from '../utils/date'

interface Props {
  notes: Note[]
  foundId?: string  // 검색에서 고른 메모 — 보이게 스크롤하고 바탕을 칠한다
  onAdd: (content: string) => void
  onRemove: (id: string) => void
  onTogglePin: (id: string) => void
}

export function MemoView({ notes, foundId, onAdd, onRemove, onTogglePin }: Props) {
  const [input, setInput] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const foundRef = useRef<HTMLLIElement>(null)
  useEffect(() => foundRef.current?.scrollIntoView({ block: 'nearest' }), [foundId])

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
    <li key={note.id} ref={note.id === foundId ? foundRef : undefined} className={`memo-row${note.id === foundId ? ' found' : ''}`}>
      <div className="memo-row-text">{note.content || note.title}</div>
      <div className="memo-row-meta">
        <span>{formatDate(note.createdAt)}</span>
        <span className="memo-row-actions">
          <button onClick={() => onTogglePin(note.id)}>{note.pinned ? L.memo.unpin : L.memo.pin}</button>
          <button className="memo-row-del" onClick={() => onRemove(note.id)} title={L.common.delete}>{L.common.delete}</button>
        </span>
      </div>
    </li>
  )

  return (
    <div className="memo-view">
      <div className="memo-scroll">
        {visible.length === 0 && <div className="memo-empty">{L.memo.empty}<div className="empty-hint">{L.memo.emptyHint}</div></div>}
        {pinned.length > 0 && (
          <>
            <div className="memo-section">{L.memo.pinned}</div>
            <ul className="memo-list">{pinned.map(row)}</ul>
          </>
        )}
        {rest.length > 0 && (
          <>
            {pinned.length > 0 && <div className="memo-section">{L.common.memo}</div>}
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
          placeholder={L.memo.placeholder}
          rows={1}
        />
        <button className="side-add-btn" onClick={handleSubmit} disabled={!input.trim()} title={L.common.add} aria-label={L.common.add}><Icon name="plus" /></button>
      </div>
    </div>
  )
}
