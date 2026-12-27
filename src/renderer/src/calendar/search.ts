import type { Todo } from '../types/todo'
import { nearestOccurrence, occurrenceId } from '../../../shared/repeat'
import { repeatOf } from '../hooks/todoOps'
import type { Note } from '../types/note'
import type { Journal } from '../types/journal'
import type { WikiNode } from '../types/wiki'

// 빠른 검색 — 다섯 기록에서 찾아 한 목록으로 (React 없이 test/ 에서 바로 시험)

export interface Records {
  todos: Todo[]
  notes: Note[]
  journals: Journal[]
  wiki: WikiNode[]
}

export interface Hit {
  kind: 'event' | 'todo' | 'memo' | 'note' | 'journal'
  id: string
  title: string
  snippet?: string  // 본문에서 찾았으면 그 언저리
  date?: string     // 'YYYY-MM-DD' — 메모·노트에는 없다
  time?: string     // 'HH:MM'
}

const SNIPPET_LEAD = 12   // 찾은 말 앞에 남길 글자 수
const SNIPPET_LEN = 80

// 맥에서 온 글은 한글 자모가 풀려 있을 수 있어 NFC 로 모은다
const fold = (s: string) => s.normalize('NFC').toLowerCase()
const oneLine = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim()

function snippetOf(body: string, words: string[]): string {
  const text = oneLine(body)
  const at = Math.min(...words.map(w => text.toLowerCase().indexOf(w)).filter(i => i >= 0))
  const from = !Number.isFinite(at) || at <= SNIPPET_LEAD ? 0 : at - SNIPPET_LEAD
  return (from ? '…' : '') + text.slice(from, from + SNIPPET_LEN)
}

// 띄어 쓴 낱말이 모두 들어 있는 것만. 제목이 그 말로 시작하는 것 → 제목에 있는 것 → 본문에 있는 것 순,
// 같으면 오늘에 가까운 날부터 (날짜 없는 것은 뒤로)
export function searchRecords({ todos, notes, journals, wiki }: Records, query: string, today: string, limit = 50): Hit[] {
  const q = fold(query).replace(/\s+/g, ' ').trim()
  if (!q) return []
  const words = q.split(' ')
  const found: { hit: Hit; rank: number; far: number }[] = []
  const now = Date.parse(today)

  const add = (hit: Hit, body = '') => {
    const title = fold(hit.title)
    const inTitle = words.every(w => title.includes(w))
    if (!inTitle && !words.every(w => title.includes(w) || fold(body).includes(w))) return
    found.push({
      hit: inTitle || !body ? hit : { ...hit, snippet: snippetOf(body, words) },
      rank: title.startsWith(q) ? 0 : inTitle ? 1 : 2,
      far: hit.date ? Math.abs(Date.parse(hit.date) - now) : Infinity,
    })
  }

  // 반복 일정은 한 번만 — 가장 가까운 다음 회차로
  for (const t of todos.map(t => nearestOccurrence(t, today) ?? t)) {
    // 지운 반복 할 일은 마지막으로 한 날로
    const last = repeatOf(t)?.ended && t.completedDates?.reduce((a, b) => (a > b ? a : b))
    if (last) {
      add({ kind: 'todo', id: occurrenceId(t.id, last), title: t.text, date: last })
      continue
    }
    add({ kind: t.kind === 'event' ? 'event' : 'todo', id: t.id, title: t.text, date: t.repeat ? undefined : t.date, time: t.start }, t.items?.join(' '))
  }
  for (const n of notes) {
    if (n.archived) continue
    const [first, ...rest] = (n.content || n.title || '').trim().split('\n')
    add({ kind: 'memo', id: n.id, title: oneLine(first) }, rest.join('\n'))
  }
  for (const w of wiki) if (w.type === 'doc') add({ kind: 'note', id: w.id, title: w.title }, w.content)
  for (const j of journals) if (j.content.trim()) add({ kind: 'journal', id: j.id, title: '', date: j.date }, j.content)

  return found
    .sort((a, b) => a.rank - b.rank || (a.far === b.far ? 0 : a.far - b.far))
    .slice(0, limit)
    .map(f => f.hit)
}
