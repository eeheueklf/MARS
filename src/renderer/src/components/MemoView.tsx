import { useEffect, useState, useRef } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { Note } from '../types/note'
import { formatDate } from '../utils/date'
import { VIEW_ONLY } from '../hooks/useRecords'

interface Props {
  notes: Note[]
  foundId?: string  // 검색에서 고른 메모 — 보이게 스크롤하고 바탕을 칠한다
  draft: string     // 쓰던 새 메모 — 탭을 바꿔도 남게 사이드바가 들고 있다
  onDraft: (text: string) => void
  onAdd: (content: string) => void
  onUpdate: (id: string, content: string) => void
  onRemove: (id: string) => void
  onTogglePin: (id: string) => void
}

// 메모를 그 자리에서 고친다 — 새 메모처럼 Enter 나 바깥 클릭이면 저장, Shift+Enter 줄바꿈, Esc 나 빈 글이면 그대로 둔다
function MemoEditor({ initial, onSave, onClose }: { initial: string; onSave: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(initial)
  const finished = useRef(false)
  const finish = (save: boolean) => {
    if (finished.current) return
    finished.current = true
    if (save && text.trim()) onSave(text.trim())
    onClose()
  }
  return (
    <textarea
      autoFocus
      className="memo-row-edit"
      aria-label={L.memo.edit}
      value={text}
      onChange={e => setText(e.target.value)}
      onFocus={e => e.target.setSelectionRange(text.length, text.length)}
      onBlur={() => finish(true)}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(true) }
        else if (e.key === 'Escape') finish(false)
      }}
    />
  )
}

export function MemoView({ notes, foundId, draft: input, onDraft: setInput, onAdd, onUpdate, onRemove, onTogglePin }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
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
      {editingId === note.id
        ? <MemoEditor initial={note.content || note.title || ''} onSave={text => { if (text !== note.content) onUpdate(note.id, text) }} onClose={() => setEditingId(null)} />
        : <div className="memo-row-text" onDoubleClick={VIEW_ONLY ? undefined : () => setEditingId(note.id)}>{note.content || note.title}</div>}
      <div className="memo-row-meta">
        <span>{formatDate(note.createdAt)}</span>
        <span className="memo-row-actions">
          <button onClick={() => setEditingId(note.id)}>{L.memo.edit}</button>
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
