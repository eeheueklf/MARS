import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { todayStr, addDays, daysBetween, weekStartStr, formatMinutes, formatShortDate, formatWeekRange, getCurrentMinutes, parseTime, relativeWeekName } from '../utils/date'
import { Todo, eventColor } from '../types/todo'
import { useTodos } from '../hooks/useTodos'
import { usePeriodNotes } from '../hooks/usePeriodNotes'
import { useJournal } from '../hooks/useJournal'
import { useClaudeUsage } from '../hooks/useClaudeUsage'
import { weekNoteKey } from '../types/periodNotes'
import { Sidebar } from './Sidebar'
import { EventPanel } from './EventPanel'
import { TimeGrid } from './TimeGrid'
import { MonthView } from './MonthView'
import { MiniCalendar } from './MiniCalendar'
import { DAY_MINUTES, DEFAULT_DURATION, Draft, DropTarget, buildDays, monthCells, shiftMonth, shortTime } from './model'

type View = { kind: 'days'; count: number } | { kind: 'month' }

const VIEW_KEY = 'cal-view'

function loadView(): View {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null')
    if (v?.kind === 'month') return { kind: 'month' }
    if (v?.kind === 'days' && Number.isInteger(v.count) && v.count >= 1 && v.count <= 7) return v
  } catch { /* 저장된 값이 없거나 깨졌으면 기본값 */ }
  return { kind: 'days', count: 7 }
}

function rangeLabel(days: string[]): string {
  const s = new Date(days[0] + 'T00:00:00')
  const e = new Date(days[days.length - 1] + 'T00:00:00')
  if (s.getFullYear() !== e.getFullYear()) {
    return `${s.getFullYear()}년 ${s.getMonth() + 1}월 – ${e.getFullYear()}년 ${e.getMonth() + 1}월`
  }
  if (s.getMonth() !== e.getMonth()) return `${s.getFullYear()}년 ${s.getMonth() + 1}월 – ${e.getMonth() + 1}월`
  return `${s.getFullYear()}년 ${s.getMonth() + 1}월`
}

function useNowMinutes(): number {
  const [now, setNow] = useState(getCurrentMinutes)
  useEffect(() => {
    const id = setInterval(() => setNow(getCurrentMinutes()), 30_000)
    return () => clearInterval(id)
  }, [])
  return now
}

export function CalendarApp() {
  const todoState = useTodos()
  const { allTodos: todos, addEvent, patchTodo: updateTodo, removeTodo } = todoState
  const nowMin = useNowMinutes()
  const today = todayStr()  // useNowMinutes 가 30초마다 다시 그려 주므로 자정이 지나면 갱신된다
  const [anchor, setAnchor] = useState(todayStr)
  const [view, setViewState] = useState<View>(loadView)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const periodNotes = usePeriodNotes()
  const { journals, saveJournal } = useJournal()
  const usage = useClaudeUsage()

  // 예전 주간 할 일 → 그 주의 기간 메모로 옮기고 지운다 (클라우드에서 합쳐진 것까지, 남아 있을 때마다)
  useEffect(() => {
    if (!todoState.ready || !periodNotes.loaded) return
    const legacy = todos.filter(t => t.week && !t.done)
    if (legacy.length === 0) return
    const additions: Record<string, string> = {}
    for (const t of legacy) {
      const key = weekNoteKey(t.week!)
      additions[key] = additions[key] ? `${additions[key]} · ${t.text}` : t.text
    }
    periodNotes.appendNotes(additions)
    todoState.removeTodos(legacy.map(t => t.id))
  }, [todoState.ready, periodNotes.loaded, todos])

  const setView = (v: View) => {
    setViewState(v)
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(v)) } catch { /* 저장 못 해도 동작엔 지장 없음 */ }
  }

  const [updateState, setUpdateState] = useState<'idle' | 'available' | 'downloaded'>('idle')
  useEffect(() => {
    window.api.onUpdateAvailable(() => setUpdateState('available'))
    window.api.onUpdateDownloaded(() => setUpdateState('downloaded'))
  }, [])

  // 보이는 날짜들 — 7일이면 일요일부터, 그 외엔 기준일부터
  const days = useMemo(() => {
    if (view.kind === 'month') return monthCells(anchor)
    const start = view.count === 7 ? weekStartStr(anchor) : anchor
    return Array.from({ length: view.count }, (_, i) => addDays(start, i))
  }, [anchor, view])

  const shift = (dir: 1 | -1) => {
    setAnchor(a => view.kind === 'month' ? shiftMonth(a, dir) : addDays(a, dir * view.count))
  }

  const openDay = (date: string) => {
    setAnchor(date)
    setView({ kind: 'days', count: 1 })
  }

  // 선택한 항목 (Delete 로 지우기) — 일정이면 오른쪽 상세 패널도 연다. 할 일은 선택 표시만
  const selectedItem = selectedId ? todos.find(t => t.id === selectedId && !!t.date) : undefined
  const selected = selectedItem?.kind === 'event' ? selectedItem : undefined

  const commitDraft = (text: string) => {
    if (!draft) return
    const id = addEvent({
      text,
      date: draft.date,
      ...(draft.start != null ? { start: formatMinutes(draft.start), end: formatMinutes(draft.end!) } : {}),
    })
    setDraft(null)
    setSelectedId(id)
  }

  // C: 새 일정 — 오늘이 보이면 다음 30분 정각부터, 아니면 보이는 첫날 오전 9시
  const newEvent = () => {
    setSelectedId(null)
    if (view.kind === 'month') {
      setDraft({ date: anchor.slice(0, 7) === today.slice(0, 7) ? today : anchor.slice(0, 8) + '01' })
      return
    }
    const date = days.includes(today) ? today : days[0]
    const start = date === today
      ? Math.min(Math.ceil((nowMin + 1) / 30) * 30, DAY_MINUTES - DEFAULT_DURATION)
      : 9 * 60
    setDraft({ date, start, end: start + DEFAULT_DURATION })
  }

  // ── 키보드 ──
  const keyRef = useRef((_: KeyboardEvent) => {})
  keyRef.current = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const target = e.target as HTMLElement
    if (target.closest('input, textarea, [contenteditable="true"]')) return
    const k = e.key.toLowerCase()
    if (k === 't') setAnchor(todayStr())
    else if (k === 'arrowleft' || k === 'k') shift(-1)
    else if (k === 'arrowright' || k === 'j') shift(1)
    else if (k === 'd') setView({ kind: 'days', count: 1 })
    else if (k === 'w') setView({ kind: 'days', count: 7 })
    else if (k === 'm') setView({ kind: 'month' })
    else if (/^[1-7]$/.test(k)) setView({ kind: 'days', count: Number(k) })
    else if (k === 'c') newEvent()
    else if (k === 'escape') setSelectedId(null)
    else if ((k === 'delete' || k === 'backspace') && selectedItem) {
      removeTodo(selectedItem.id)
      setSelectedId(null)
    } else return
    e.preventDefault()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 사이드바: 기준일의 일정
  const agenda = useMemo(() => {
    const { allDay, timed } = buildDays(todos, [anchor])[anchor]
    return [
      ...allDay.filter(t => t.kind === 'event').map(t => ({ todo: t, time: '종일' })),
      ...timed.map(ev => ({ todo: ev.todo, time: shortTime(ev.start) })),
    ]
  }, [todos, anchor])

  // 미니 달력의 점 — 일기를 쓴 날
  const markedDates = useMemo(
    () => new Set(journals.filter(j => j.content.trim()).map(j => j.date)),
    [journals]
  )

  // 주·일 보기 위 한 줄 메모 — 기준일이 든 주 (월 보기에는 없음)
  const weekStart = weekStartStr(anchor)
  const weekLabel = relativeWeekName(weekStart) ?? formatWeekRange(weekStart)

  const viewName = view.kind === 'month' ? 'month' : view.count === 7 ? 'week' : view.count === 1 ? 'day' : 'custom'
  const title = view.kind === 'month'
    ? `${anchor.slice(0, 4)}년 ${Number(anchor.slice(5, 7))}월`
    : rangeLabel(days)
  // 끌어서 다른 날로 — 일정은 여러 날 길이를 유지, 할 일은 하위 항목과 함께
  const moveDays = (t: Todo, delta: number) => {
    if (t.kind === 'event') {
      updateTodo(t.id, { date: addDays(t.date!, delta), endDate: t.endDate ? addDays(t.endDate, delta) : undefined })
    } else {
      todoState.moveToDate(t.id, addDays(t.date!, delta))
    }
  }

  // 할 일 목록에서 끌어다 놓기 — 시간표면 그 시각(길이는 원래대로, 없으면 1시간), 종일 줄이면 시간 빼기,
  // 월 칸이면 날짜만. 주간 할 일은 날짜가 생기며 주간 목록에서 빠진다.
  const dropTodo = (id: string, target: DropTarget) => {
    const t = todos.find(x => x.id === id)
    // 매일 반복·하위 할 일은 날짜 개념이 달라서 옮기지 않는다
    if (!t || t.repeat === 'daily' || t.parentId) return
    const patch: Partial<Todo> = { date: target.date, week: undefined }
    if (target.start === null) {
      patch.start = undefined
      patch.end = undefined
    } else if (target.start != null) {
      const s0 = t.start ? parseTime(t.start) : 0
      const dur = t.start && t.end && parseTime(t.end) > s0 ? parseTime(t.end) - s0 : DEFAULT_DURATION
      const start = Math.min(target.start, DAY_MINUTES - dur)
      patch.start = formatMinutes(start)
      patch.end = formatMinutes(start + dur)
      patch.endDate = undefined  // 시간 일정은 하루짜리
    }
    if (t.kind === 'event' && t.endDate && target.start === undefined) {
      patch.endDate = addDays(target.date, daysBetween(t.date!, t.endDate))
    }
    updateTodo(id, patch)
  }

  const viewProps = {
    days, todos, today, selectedId, draft, usage,
    onSelect: setSelectedId, onDraft: setDraft, onCommitDraft: commitDraft, onUpdate: updateTodo, onOpenDay: openDay,
    onMoveDays: moveDays,
    onDropTodo: dropTodo,
  }

  return (
    <div className={`cal${selected ? ' has-panel' : ''}`}>
      <aside className="cal-side">
        <MiniCalendar
          anchor={anchor}
          today={today}
          markedDates={markedDates}
          onPick={setAnchor}
        />
        {updateState !== 'idle' && (
          <div className="update-banner">
            {updateState === 'available' && <span>업데이트 다운로드 중...</span>}
            {updateState === 'downloaded' && (
              <>
                <span>업데이트 준비 완료</span>
                <button onClick={() => window.api.installUpdate()}>지금 설치</button>
              </>
            )}
          </div>
        )}
        <div className="cal-agenda">
          <div className="cal-agenda-title">{anchor === today ? '오늘' : formatShortDate(anchor)}</div>
          {agenda.length === 0 && <div className="cal-agenda-empty">일정 없음</div>}
          {agenda.map(({ todo, time }) => (
            <button
              key={todo.id}
              className={`cal-agenda-item${todo.id === selectedId ? ' selected' : ''}`}
              style={{ '--ev': eventColor(todo) } as CSSProperties}
              onClick={() => setSelectedId(todo.id)}
            >
              <span className="cal-agenda-bar" />
              <span className="cal-agenda-text">{todo.text}</span>
              <span className="cal-agenda-time">{time}</span>
            </button>
          ))}
        </div>
        <Sidebar
          todos={todoState}
          journals={journals}
          onSaveJournal={saveJournal}
          date={anchor}
          onOpenDate={setAnchor}
        />
        <div className="cal-shortcuts">
          <kbd>C</kbd> 새 일정 · <kbd>T</kbd> 오늘 · <kbd>D</kbd>/<kbd>W</kbd>/<kbd>M</kbd> 보기 · <kbd>1</kbd>–<kbd>7</kbd> 일수
        </div>
      </aside>

      <div className="cal-main">
        <header className="cal-top">
          <h1 className="cal-title">{title}</h1>
          <div className="cal-nav">
            <div className="cal-seg" role="tablist">
              <button className={viewName === 'day' ? 'active' : ''} onClick={() => setView({ kind: 'days', count: 1 })} title="D">일</button>
              <button className={viewName === 'week' ? 'active' : ''} onClick={() => setView({ kind: 'days', count: 7 })} title="W">주</button>
              <button className={viewName === 'month' ? 'active' : ''} onClick={() => setView({ kind: 'month' })} title="M">월</button>
              {viewName === 'custom' && view.kind === 'days' && <button className="active">{view.count}일</button>}
            </div>
            <button className="cal-btn" onClick={() => setAnchor(today)} title="오늘 (T)">오늘</button>
            <button className="cal-icon-btn" onClick={() => shift(-1)} title="이전 (←)">‹</button>
            <button className="cal-icon-btn" onClick={() => shift(1)} title="다음 (→)">›</button>
          </div>
        </header>

        {view.kind !== 'month' && (
          <PeriodNote
            label={weekLabel}
            value={periodNotes.notes[weekNoteKey(weekStart)] ?? ''}
            onChange={text => periodNotes.setNote(weekNoteKey(weekStart), text)}
          />
        )}

        {view.kind === 'month'
          ? <MonthView {...viewProps} month={anchor.slice(0, 7)} />
          : <TimeGrid {...viewProps} nowMin={nowMin} />}
      </div>

      {selected && (
        <EventPanel
          todo={selected}
          onChange={patch => updateTodo(selected.id, patch)}
          onDelete={() => { removeTodo(selected.id); setSelectedId(null) }}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}


// 그 주에 적어 두고 보는 한 줄 (Enter 나 바깥 클릭으로 마무리, 입력할 때마다 저장)
function PeriodNote({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return (
    <div className="cal-period-note">
      <span className="cal-period-note-label">{label}</span>
      <input
        className="cal-period-note-input"
        value={value}
        placeholder="적어 두고 볼 것"
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur() }}
      />
    </div>
  )
}
