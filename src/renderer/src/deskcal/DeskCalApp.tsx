import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { Todo, withDate } from '../types/todo'
import { Note } from '../types/note'
import { Journal } from '../types/journal'
import { PlannerData, ACTIVITIES, ActivityType } from '../types/planner'
import {
  getCalendarCells, todayStr, formatMonthLabel, weekStartStr, thisWeekStr,
} from '../utils/date'
import {
  Settings,
  DeskcalBg,
  DESKCAL_DEFAULT_BG,
  DESKCAL_DEFAULT_BG_OPACITY,
  DESKCAL_DEFAULT_SCALE,
  DESKCAL_MIN_SCALE,
  DESKCAL_MAX_SCALE,
} from '../types/settings'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

type DataKey = 'todos' | 'notes' | 'settings' | 'inbox' | 'journals' | 'planner' | 'wiki' | 'all'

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

  const addWeekTodo = async (week: string, text: string) => {
    const trimmed = text.trim()
    if (!trimmed) return
    const existing = await window.api.loadTodos()
    const next: Todo[] = [
      ...existing,
      { id: crypto.randomUUID(), text: trimmed, done: false, week },
    ]
    await window.api.saveTodos(next)
    setTodos(next)
  }

  // 주간 할 일을 끝내면 그날 한 일로 옮긴다 (메인 앱 useTodos.toggleTodo 와 동일)
  const completeWeekTodo = async (id: string) => {
    const existing = await window.api.loadTodos()
    const next = existing.map(t =>
      t.id === id && t.week && !t.done ? { ...withDate(t, todayStr()), done: true } : t
    )
    await window.api.saveTodos(next)
    setTodos(next)
  }

  const removeTodo = async (id: string) => {
    const existing = await window.api.loadTodos()
    const next = existing.filter(t => t.id !== id)
    await window.api.saveTodos(next)
    setTodos(next)
  }

  return { todos, notes, journals, planner, addEvent, addWeekTodo, completeWeekTodo, removeTodo }
}

function useAppearance() {
  const [bg, setBg] = useState<DeskcalBg>(DESKCAL_DEFAULT_BG)
  const [bgOpacity, setBgOpacity] = useState(DESKCAL_DEFAULT_BG_OPACITY)

  useEffect(() => {
    const load = () =>
      window.api.loadSettings().then((s: unknown) => {
        const deskcal = (s as Settings | null)?.deskcal
        setBg(deskcal?.bg ?? DESKCAL_DEFAULT_BG)
        setBgOpacity(deskcal?.bgOpacity ?? DESKCAL_DEFAULT_BG_OPACITY)
        // 창 크기는 main 이 바꾸고, 글자·여백은 같은 비율로 확대/축소
        const scale = Math.min(DESKCAL_MAX_SCALE, Math.max(DESKCAL_MIN_SCALE, deskcal?.scale ?? DESKCAL_DEFAULT_SCALE))
        document.documentElement.style.zoom = String(scale / DESKCAL_DEFAULT_SCALE)
      })
    load()
    const off = window.api.onDataChanged((key: DataKey) => {
      if (key === 'settings' || key === 'all') load()
    })
    return () => { off?.() }
  }, [])

  return { bg, bgOpacity }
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
  const { todos, notes, journals, planner, addEvent, addWeekTodo, completeWeekTodo, removeTodo } = useAllData()
  const { bg, bgOpacity } = useAppearance()
  const [editingDate, setEditingDate] = useState<string | null>(null)
  const [editingWeek, setEditingWeek] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const thisWeek = thisWeekStr()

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

  const weekTodosByWeek = useMemo(() => {
    const map: Record<string, Todo[]> = {}
    for (const t of todos) {
      // 완료하면 그날 할 일로 옮겨지므로 미완료만
      if (t.kind === 'event' || !t.week || t.done) continue
      ;(map[t.week] ??= []).push(t)
    }
    return map
  }, [todos])

  // 입력창 blur 와 다른 칸 click 이 같은 입력을 두 번 저장하지 않도록 한 번만 커밋
  const draftOpenRef = useRef(false)

  const startDraft = (target: { date: string } | { week: string }) => {
    draftOpenRef.current = true
    setEditingDate('date' in target ? target.date : null)
    setEditingWeek('week' in target ? target.week : null)
    setDraft('')
  }

  const commitDraft = async () => {
    const open = draftOpenRef.current
    draftOpenRef.current = false
    setEditingDate(null)
    setEditingWeek(null)
    setDraft('')
    if (!open) return
    if (editingDate) await addEvent(editingDate, draft)
    else if (editingWeek) await addWeekTodo(editingWeek, draft)
  }

  const cancelDraft = () => {
    draftOpenRef.current = false
    setEditingDate(null)
    setEditingWeek(null)
    setDraft('')
  }

  const renderDraftInput = (placeholder: string) => (
    <input
      className="deskcal-event-input"
      value={draft}
      autoFocus
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commitDraft()
        else if (e.key === 'Escape') cancelDraft()
      }}
      onBlur={commitDraft}
      onClick={(e) => e.stopPropagation()}
    />
  )

  const renderWeekCell = (row: Array<string | null>, rowIdx: number) => {
    const first = row.find((d): d is string => !!d)
    if (!first) return <div key={`w${rowIdx}`} className="deskcal-week empty" />
    const week = weekStartStr(first)
    const items = weekTodosByWeek[week] ?? []
    const shown = items.slice(0, 5)
    const extra = items.length - shown.length
    const isEditing = editingWeek === week
    const [, m, d] = week.split('-').map(Number)
    return (
      <div
        key={`w${rowIdx}`}
        className={[
          'deskcal-week',
          week === thisWeek ? 'current' : '',
          isEditing ? 'editing' : '',
        ].filter(Boolean).join(' ')}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('.deskcal-todos li')) return
          if ((editingDate || editingWeek) && editingWeek !== week) {
            commitDraft()
            return
          }
          startDraft({ week })
        }}
      >
        <div className="deskcal-week-inner">
          <div className="deskcal-week-label">{m}/{d} 주</div>
          {shown.length > 0 && (
            <ul className="deskcal-todos">
              {shown.map(t => (
                <li
                  key={t.id}
                  className="week-item"
                  onClick={(e) => { e.stopPropagation(); completeWeekTodo(t.id) }}
                  title="완료 (오늘 한 일로 옮겨짐)"
                >
                  <span className="dot">○</span>
                  <span className="txt">{t.text}</span>
                  <button
                    className="deskcal-event-del"
                    onClick={(e) => { e.stopPropagation(); removeTodo(t.id) }}
                    title="삭제"
                  >×</button>
                </li>
              ))}
              {extra > 0 && <li className="more">+{extra}</li>}
            </ul>
          )}
          {isEditing && renderDraftInput('주간 할 일 입력 후 Enter')}
        </div>
      </div>
    )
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
    <div
      className="deskcal"
      data-bg={bg}
      style={{ '--dc-bg-opacity': bgOpacity } as CSSProperties}
    >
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
        <div className="deskcal-weekday week">주간</div>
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
        {Array.from({ length: 6 }, (_, r) => [
          renderWeekCell(paddedCells.slice(r * 7, r * 7 + 7), r),
          ...paddedCells.slice(r * 7, r * 7 + 7).map((dateStr, c) => renderDayCell(dateStr, r * 7 + c)),
        ])}
      </div>
    </div>
  )

  function renderDayCell(dateStr: string | null, i: number) {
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
          if ((editingDate || editingWeek) && editingDate !== dateStr) {
            commitDraft()
            return
          }
          startDraft({ date: dateStr })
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
        {isEditing && renderDraftInput('일정 입력 후 Enter')}
      </div>
    )
  }
}
