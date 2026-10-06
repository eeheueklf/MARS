import { useEffect, useMemo, useState } from 'react'
import { Todo } from '../types/todo'
import { Note } from '../types/note'
import { Journal } from '../types/journal'
import { PlannerData, ACTIVITIES, ActivityType } from '../types/planner'
import { getCalendarCells, todayStr, formatMonthLabel } from '../utils/date'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

type DataKey = 'todos' | 'notes' | 'settings' | 'inbox' | 'journals' | 'planner' | 'all'

function useAllData() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [journals, setJournals] = useState<Journal[]>([])
  const [planner, setPlanner] = useState<PlannerData>({})

  const loadTodos = () => window.api.loadTodos().then(setTodos)
  const loadNotes = () => window.api.loadNotes().then(setNotes)
  const loadJournals = () => window.api.loadJournals().then(setJournals)
  const loadPlanner = () =>
    window.api.loadPlanner().then((d: unknown) => setPlanner((d as PlannerData) ?? {}))

  useEffect(() => {
    loadTodos(); loadNotes(); loadJournals(); loadPlanner()
    const off = window.api.onDataChanged((key: DataKey) => {
      if (key === 'todos' || key === 'all') loadTodos()
      if (key === 'notes' || key === 'all') loadNotes()
      if (key === 'journals' || key === 'all') loadJournals()
      if (key === 'planner' || key === 'all') loadPlanner()
    })
    return () => { off?.() }
  }, [])

  const addEvent = async (date: string, text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const existing = await window.api.loadTodos()
    const next: Todo[] = [
      ...existing,
      {
        id: crypto.randomUUID(),
        text: trimmed,
        done: false,
        kind: 'event',
        date,
      },
    ]
    await window.api.saveTodos(next)
    setTodos(next)
  }

  const removeTodo = async (id: string) => {
    const existing = await window.api.loadTodos()
    const next = existing.filter(t => t.id !== id)
    await window.api.saveTodos(next)
    setTodos(next)
  }

  return { todos, notes, journals, planner, addEvent, removeTodo }
}

function dayActivityColor(planner: PlannerData, date: string): string | null {
  const day = planner[date]
  if (!day) return null
  const counts: Partial<Record<ActivityType, number>> = {}
  Object.values(day.actual).forEach(a => { counts[a] = (counts[a] ?? 0) + 1 })
  let topId: ActivityType | null = null
  let topCount = 0
  for (const a of ACTIVITIES) {
    const c = counts[a.id] ?? 0
    if (c > topCount) { topCount = c; topId = a.id }
  }
  if (!topId) return null
  return ACTIVITIES.find(a => a.id === topId)!.color
}

export function DeskCalApp() {
  const today = todayStr()
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [month, setMonth] = useState(() => new Date().getMonth())
  const { todos, notes, journals, planner, addEvent, removeTodo } = useAllData()
  const [editingDate, setEditingDate] = useState<string | null>(null)
  const [draft, setDraft] = useState('')

  const cells = useMemo(() => getCalendarCells(year, month), [year, month])

  const todosByDate = useMemo(() => {
    const map: Record<string, Todo[]> = {}
    for (const t of todos) {
      if (t.kind === 'event') continue
      if (t.repeat === 'daily') {
        for (const d of t.completedDates ?? []) {
          (map[d] ??= []).push({ ...t, done: true })
        }
        continue
      }
      if (!t.date) continue
      ;(map[t.date] ??= []).push(t)
    }
    return map
  }, [todos])

  const eventsByDate = useMemo(() => {
    const map: Record<string, Todo[]> = {}
    for (const t of todos) {
      if (t.kind !== 'event' || !t.date) continue
      ;(map[t.date] ??= []).push(t)
    }
    return map
  }, [todos])

  const commitDraft = async () => {
    if (editingDate) await addEvent(editingDate, draft)
    setEditingDate(null)
    setDraft('')
  }

  const cancelDraft = () => {
    setEditingDate(null)
    setDraft('')
  }

  const notesByDate = useMemo(() => {
    const map: Record<string, Note[]> = {}
    for (const n of notes) {
      if (n.archived) continue
      const d = n.createdAt.slice(0, 10)
      ;(map[d] ??= []).push(n)
    }
    return map
  }, [notes])

  const journalByDate = useMemo(() => {
    const map: Record<string, Journal> = {}
    for (const j of journals) map[j.date] = j
    return map
  }, [journals])

  const prevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11) }
    else setMonth(m => m - 1)
  }
  const nextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0) }
    else setMonth(m => m + 1)
  }
  const goToday = () => {
    const d = new Date()
    setYear(d.getFullYear())
    setMonth(d.getMonth())
  }

  // 6주 고정 — 레이아웃이 월마다 들쭉날쭉하지 않게
  const paddedCells: Array<string | null> = [...cells]
  while (paddedCells.length < 42) paddedCells.push(null)

  return (
    <div className="deskcal">
      <div className="deskcal-header">
        <button className="deskcal-nav" onClick={prevMonth} aria-label="prev">‹</button>
        <div className="deskcal-month-label">
          <span className="deskcal-year">{year}</span>
          <span className="deskcal-month">{formatMonthLabel(year, month).split(' ')[1]}</span>
        </div>
        <button className="deskcal-nav" onClick={nextMonth} aria-label="next">›</button>
        <button className="deskcal-today-btn" onClick={goToday}>오늘</button>
      </div>

      <div className="deskcal-weekdays">
        {WEEKDAYS.map((d, i) => (
          <div
            key={d}
            className={`deskcal-weekday${i === 0 ? ' sun' : ''}${i === 6 ? ' sat' : ''}`}
          >
            {d}
          </div>
        ))}
      </div>

      <div className="deskcal-grid">
        {paddedCells.map((dateStr, i) => {
          const col = i % 7
          if (!dateStr) return <div key={i} className="deskcal-cell empty" />
          const dayNum = parseInt(dateStr.slice(8), 10)
          const isToday = dateStr === today
          const isFuture = dateStr > today
          const inMonth = parseInt(dateStr.slice(5, 7), 10) === month + 1
          const dayTodos = todosByDate[dateStr] ?? []
          const dayEvents = eventsByDate[dateStr] ?? []
          const dayNotes = notesByDate[dateStr] ?? []
          const hasJournal = !!journalByDate[dateStr]
          const activityColor = dayActivityColor(planner, dateStr)

          const previewEvents = dayEvents.slice(0, 2)
          const remainingSlots = Math.max(0, 3 - previewEvents.length)
          const rootTodos = dayTodos.filter(t => !t.parentId)
          const previewTodos = rootTodos.slice(0, remainingSlots)
          const extraCount = Math.max(0, rootTodos.length + dayEvents.length - previewTodos.length - previewEvents.length)
          const notePreview = dayNotes[0]?.content || dayNotes[0]?.title

          const isEditing = editingDate === dateStr
          return (
            <div
              key={dateStr}
              className={[
                'deskcal-cell',
                isToday ? 'today' : '',
                isFuture ? 'future' : '',
                !inMonth ? 'out' : '',
                col === 0 ? 'sun' : '',
                col === 6 ? 'sat' : '',
                isEditing ? 'editing' : '',
              ].filter(Boolean).join(' ')}
              onClick={(e) => {
                if ((e.target as HTMLElement).closest('.deskcal-event-del')) return
                if (editingDate && editingDate !== dateStr) {
                  commitDraft()
                  return
                }
                setEditingDate(dateStr)
                setDraft('')
              }}
            >
              <div className="deskcal-cell-header">
                <span className="deskcal-day-num">{dayNum}</span>
                <div className="deskcal-badges">
                  {hasJournal && <span className="deskcal-badge journal" title="일기">✎</span>}
                  {activityColor && (
                    <span
                      className="deskcal-badge activity"
                      style={{ background: activityColor }}
                      title="플래너"
                    />
                  )}
                </div>
              </div>
              {(previewEvents.length > 0 || previewTodos.length > 0) && (
                <ul className="deskcal-todos">
                  {previewEvents.map(ev => (
                    <li key={ev.id} className="event">
                      <span className="event-marker" />
                      <span className="txt">{ev.text}</span>
                      <button
                        className="deskcal-event-del"
                        onClick={(e) => { e.stopPropagation(); removeTodo(ev.id) }}
                        title="삭제"
                      >×</button>
                    </li>
                  ))}
                  {previewTodos.map(t => (
                    <li key={t.id} className={t.done ? 'done' : ''}>
                      <span className="dot">{t.done ? '✓' : '·'}</span>
                      <span className="txt">{t.text}</span>
                    </li>
                  ))}
                  {extraCount > 0 && <li className="more">+{extraCount}</li>}
                </ul>
              )}
              {previewEvents.length === 0 && previewTodos.length === 0 && notePreview && !isEditing && (
                <div className="deskcal-note-preview">{notePreview}</div>
              )}
              {isEditing && (
                <input
                  className="deskcal-event-input"
                  value={draft}
                  autoFocus
                  placeholder="일정 입력 후 Enter"
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitDraft()
                    else if (e.key === 'Escape') cancelDraft()
                  }}
                  onBlur={commitDraft}
                  onClick={(e) => e.stopPropagation()}
                />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
