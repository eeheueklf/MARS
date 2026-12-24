import { useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { Todo } from '../types/todo'
import type { Note } from '../types/note'
import type { Journal } from '../types/journal'
import type { WikiNode } from '../types/wiki'
import { formatShortDate, parseTime } from '../utils/date'
import { shortTime } from './model'
import { Hit, searchRecords } from './search'

interface Props {
  todos: Todo[]
  journals: Journal[]
  today: string
  onPick: (hit: Hit) => void
  onClose: () => void
}

const whenOf = (h: Hit) => h.date && `${formatShortDate(h.date)}${h.time ? ` ${shortTime(parseTime(h.time))}` : ''}`

// 빠른 검색 (Ctrl+K) — 글자를 치면 바로 찾고, ↑·↓ 로 골라 Enter 로 연다. 포커스는 늘 입력 칸에 둔다
export function SearchDialog({ todos, journals, today, onPick, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  // 메모와 노트는 사이드바가 따로 들고 있어서 열 때마다 파일에서 읽는다
  const [notes, setNotes] = useState<Note[]>([])
  const [wiki, setWiki] = useState<WikiNode[]>([])
  useEffect(() => {
    dialogRef.current!.showModal()
    let alive = true
    const failed = (err: unknown) => console.error('[search] load failed', err)
    window.api.loadNotes().then(d => { if (alive) setNotes(d) }).catch(failed)
    window.api.loadWiki().then(d => { if (alive) setWiki(d) }).catch(failed)
    return () => { alive = false }
  }, [])

  const hits = useMemo(
    () => searchRecords({ todos, notes, journals, wiki }, query, today),
    [todos, notes, journals, wiki, query, today]
  )
  useEffect(() => { listRef.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return  // 한글 조합 중의 Enter 는 글자를 마치는 것
    if (e.key === 'Enter') { if (hits[at]) onPick(hits[at]) }
    else if (e.key === 'ArrowDown') setAt(i => Math.min(i + 1, Math.max(0, hits.length - 1)))
    else if (e.key === 'ArrowUp') setAt(i => Math.max(i - 1, 0))
    else return
    e.preventDefault()
  }

  return (
    <dialog
      ref={dialogRef}
      className="cal-search"
      aria-label={L.search.title}
      onClose={onClose}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}  // 바깥을 누르면 닫는다
    >
      <div className="cal-search-body">
        <div className="cal-search-field">
          <Icon name="search" />
          <input
            autoFocus
            value={query}
            onChange={e => { setQuery(e.target.value); setAt(0) }}
            onKeyDown={handleKeyDown}
            placeholder={L.search.placeholder}
            aria-label={L.search.title}
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls="cal-search-list"
            aria-activedescendant={hits[at] ? `cal-search-${at}` : undefined}
          />
        </div>
        {hits.length > 0 && (
          <ul ref={listRef} id="cal-search-list" className="cal-search-list" role="listbox" aria-label={L.search.title}>
            {hits.map((h, i) => (
              <li
                key={h.kind + h.id}
                id={`cal-search-${i}`}
                className={`cal-search-hit${i === at ? ' active' : ''}`}
                role="option"
                aria-selected={i === at}
                onMouseMove={() => setAt(i)}
                onMouseDown={e => e.preventDefault()}
                onClick={() => onPick(h)}
              >
                <span className="cal-search-kind">{L.search.kinds[h.kind]}</span>
                <span className="cal-search-text">
                  {h.title}
                  {h.snippet && <span className={h.title ? 'cal-search-snippet' : undefined}>{h.snippet}</span>}
                </span>
                <span className="cal-search-when">{whenOf(h)}</span>
              </li>
            ))}
          </ul>
        )}
        {query.trim() && hits.length === 0 && <div className="cal-search-empty" role="status">{L.search.empty}</div>}
      </div>
    </dialog>
  )
}
