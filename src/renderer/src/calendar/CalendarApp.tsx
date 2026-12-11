import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { todayStr, addDays, daysBetween, weekStartStr, formatMinutes, formatShortDate, getCurrentMinutes, parseTime } from '../utils/date'
import { Todo, DEFAULT_EVENT_COLOR, markColor } from '../types/todo'
import type { ActivityType } from '../types/planner'
import { usePlanner } from '../hooks/usePlanner'
import { useTodos } from '../hooks/useTodos'
import { VIEW_ONLY, useLoadFailed } from '../hooks/useRecords'
import { getSettings, useWeekStart } from '../hooks/useSettings'
import { useJournal } from '../hooks/useJournal'
import { useClaudeUsage } from '../hooks/useClaudeUsage'
import { useActivityProposals, useLiveActivity } from '../hooks/useActivityProposals'
import { PROPOSAL_ID_PREFIX, matchTodo, sortProposals, stepProposal } from '../types/activity'
import type { ActivityProposal } from '../../../shared/claude'
import { Sidebar } from './Sidebar'
import { CalendarToolbar } from './CalendarToolbar'
import { TimeGrid, Tool } from './TimeGrid'
import { DayStream } from './DayStream'
import { MonthView } from './MonthView'
import { MiniCalendar } from './MiniCalendar'
import { ProposalPanel } from './ProposalPanel'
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
  return L.date.rangeTitle(new Date(days[0] + 'T00:00:00'), new Date(days[days.length - 1] + 'T00:00:00'))
}

// 이미 완료한 시간 블록(시간을 잡은 할 일)이 제안 구간의 절반 넘게 덮으면 같은 일로 보고 제안을 띄우지 않는다.
// 아직 안 끝낸 블록이 덮으면 제안을 띄우고, 확정할 때 그 블록을 완료로 바꾼다 (matchTodo)
function coveredByBlock(p: ActivityProposal, todos: Todo[]): boolean {
  const s = parseTime(p.start)
  const e = parseTime(p.end)
  return todos.some(t => {
    if (t.kind === 'event' || !t.done || t.date !== p.date || !t.start || !t.end) return false
    const overlap = Math.min(e, parseTime(t.end)) - Math.max(s, parseTime(t.start))
    return overlap >= (e - s) / 2
  })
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
  const [draft, setDraftState] = useState<Draft | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // 아래쪽 막대 — 도구, 다음에 그릴 일정의 색, 칠할 활동
  const [tool, setToolState] = useState<Tool>('draw')
  const [drawColor, setDrawColor] = useState(DEFAULT_EVENT_COLOR)
  const [paintActivity, setPaintActivity] = useState<ActivityType>('study')
  const planner = usePlanner()
  // 칠하는 동안에는 블록을 누를 수 없으므로 선택을 풀어 둔다
  const setTool = (t: Tool) => { setToolState(t); if (t === 'paint') setSelectedId(null) }
  // 보기 전용이면 새 일정을 열지 않는다 (C 키, 빈 칸 클릭 모두 여기를 거친다). 새 일정은 막대에서 골라 둔 색으로
  const setDraft = (d: Draft | null) => {
    if (VIEW_ONLY && d !== null) return
    setDraftState(d && { ...d, color: drawColor === DEFAULT_EVENT_COLOR ? undefined : drawColor })
  }
  const { journals, saveJournal } = useJournal()
  const usage = useClaudeUsage()
  const activity = useActivityProposals(today)
  const proposals = useMemo(
    () => sortProposals(activity.proposals.filter(p => !coveredByBlock(p, todos))),
    [activity.proposals, todos]
  )
  const live = useLiveActivity()
  const loadFailed = useLoadFailed()  // 기록 파일을 못 읽는 중 — 다시 읽힐 때까지 저장되지 않는다

  const setView = (v: View) => {
    setViewState(v)
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(v)) } catch { /* 저장 못 해도 동작엔 지장 없음 */ }
  }

  const [updateState, setUpdateState] = useState<'idle' | 'available' | 'downloaded'>('idle')
  useEffect(() => {
    const offAvailable = window.api.onUpdateAvailable(() => setUpdateState('available'))
    const offDownloaded = window.api.onUpdateDownloaded(() => setUpdateState('downloaded'))
    return () => { offAvailable(); offDownloaded() }
  }, [])

  // 보이는 날짜들 — 7일이면 그 주 첫날부터, 그 외엔 기준일부터 (시작 요일은 설정에 따라)
  const weekStart = useWeekStart()
  const days = useMemo(() => {
    if (view.kind === 'month') return monthCells(anchor)
    const start = view.count === 7 ? weekStartStr(anchor) : anchor
    return Array.from({ length: view.count }, (_, i) => addDays(start, i))
  }, [anchor, view, weekStart])

  const shift = (dir: 1 | -1) => {
    setAnchor(a => view.kind === 'month' ? shiftMonth(a, dir) : addDays(a, dir * view.count))
  }

  const openDay = (date: string) => {
    setAnchor(date)
    setView({ kind: 'days', count: 1 })
  }

  // 선택한 항목 (Delete 로 지우기) — 아래쪽 막대에서 고친다 (일정·할 일 모두)
  const panelItem = selectedId ? todos.find(t => t.id === selectedId && !!t.date) : undefined
  const selectedProposal = selectedId?.startsWith(PROPOSAL_ID_PREFIX)
    ? proposals.find(p => PROPOSAL_ID_PREFIX + p.id === selectedId)
    : undefined

  // 선택한 제안과 같은 일로 보이는 할 일 — 있으면 확정할 때 새 블록 대신 그 할 일을 완료로 바꾼다
  const proposalMatch = useMemo(
    () => selectedProposal && matchTodo(selectedProposal, todos),
    [selectedProposal, todos]
  )

  // 이전·다음 제안으로 — 다른 날이나 화면 밖에 있어 안 보이는 제안을 찾아간다.
  // 그 날의 일 보기로 옮겨 제안을 선택하고, 그려진 뒤 블록이 보이게 스크롤한다
  const [proposalJump, setProposalJump] = useState(0)
  const goProposal = (dir: 1 | -1) => {
    const p = stepProposal(proposals, selectedProposal?.id, dir)
    if (!p) return
    setAnchor(p.date)
    setView({ kind: 'days', count: 1 })
    setSelectedId(PROPOSAL_ID_PREFIX + p.id)
    setProposalJump(n => n + 1)
  }
  useEffect(() => {
    if (proposalJump) document.querySelector('.cal-event.proposal.selected')?.scrollIntoView({ block: 'center' })
  }, [proposalJump])
  const proposalIndex = selectedProposal ? proposals.indexOf(selectedProposal) : -1

  // 제안 확정 — 완료한 시간 블록으로 남기고 그 블록을 선택해 둔다 (시간을 고치려면 바로 고칠 수 있게).
  // into 를 주면 새로 만들지 않고 그 할 일을 이 시간에 완료한 것으로 바꾼다 (이름은 할 일 것 그대로)
  const acceptProposal = (p: ActivityProposal, name: string, into?: Todo) => {
    let id = into?.id
    if (id) updateTodo(id, { done: true, start: p.start, end: p.end })
    else id = todoState.addDoneBlock({ text: name, date: p.date, start: p.start, end: p.end })
    activity.resolve(p.id, 'accepted')
    setSelectedId(id)
  }
  const dismissProposal = (p: ActivityProposal) => {
    activity.resolve(p.id, 'dismissed')
    setSelectedId(null)
  }

  const commitDraft = (text: string) => {
    if (!draft) return
    const id = addEvent({
      text,
      date: draft.date,
      ...(draft.start != null ? { start: formatMinutes(draft.start), end: formatMinutes(draft.end!) } : {}),
      ...(draft.color ? { color: draft.color } : {}),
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
    else if ((k === 'delete' || k === 'backspace') && panelItem && !VIEW_ONLY) {
      removeTodo(panelItem.id)
      setSelectedId(null)
    } else if ((k === 'delete' || k === 'backspace') && selectedProposal) {
      dismissProposal(selectedProposal)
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
      ...allDay.filter(t => t.kind === 'event').map(t => ({ todo: t, time: null as string | null })),
      ...timed.map(ev => ({ todo: ev.todo, time: shortTime(ev.start) })),
    ]
  }, [todos, anchor])

  // 미니 달력의 점 — 일기를 쓴 날
  const markedDates = useMemo(
    () => new Set(journals.filter(j => j.content.trim()).map(j => j.date)),
    [journals]
  )


  const viewName = view.kind === 'month' ? 'month' : view.count === 7 ? 'week' : view.count === 1 ? 'day' : 'custom'
  const title = view.kind === 'month'
    ? L.date.monthTitle(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)))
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
  // 월 칸이면 날짜만 (그날의 할 일이 된다 — 오늘 칸은 MonthView 가 받지 않는다).
  const dropTodo = (id: string, target: DropTarget) => {
    const t = todos.find(x => x.id === id)
    // 매일 반복·하위 할 일은 날짜 개념이 달라서 옮기지 않는다
    if (!t || t.repeat === 'daily' || t.parentId) return
    const patch: Partial<Todo> = { date: target.date }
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

  // 지금 작업 중 — 오늘 시작한 것이면 시간표의 오늘 칸에 시작부터 지금까지를 띠로 그린다
  const liveStart = live?.date === today ? parseTime(live.start) : undefined

  const viewProps = {
    days, todos, today, selectedId, draft, usage, liveStart,
    tool, planner: planner.data, paintActivity, onPaint: planner.setBlocks,
    onSelect: setSelectedId, onDraft: setDraft, onCommitDraft: commitDraft, onUpdate: updateTodo, onOpenDay: openDay,
    onMoveDays: moveDays,
    onDropTodo: dropTodo,
  }

  return (
    <div className={`cal${selectedProposal ? ' has-panel' : ''}${VIEW_ONLY ? ' view-only' : ''}`}>
      <aside className="cal-side">
        <MiniCalendar
          anchor={anchor}
          today={today}
          markedDates={markedDates}
          onPick={setAnchor}
        />
        {loadFailed && <div className="update-banner warn" role="alert">{L.cal.loadFailed}</div>}
        {updateState !== 'idle' && (
          <div className="update-banner">
            {updateState === 'available' && <span>{L.cal.updateDownloading}</span>}
            {updateState === 'downloaded' && (
              <>
                <span>{L.cal.updateReady}</span>
                <button onClick={() => window.api.installUpdate()}>{L.cal.installNow}</button>
              </>
            )}
          </div>
        )}
        <div className="cal-agenda">
          <div className="cal-agenda-title">{anchor === today ? L.common.today : formatShortDate(anchor)}</div>
          {agenda.length === 0 && <div className="cal-agenda-empty">{L.cal.noEvents}</div>}
          {agenda.map(({ todo, time }) => (
            <button
              key={todo.id}
              className={`cal-agenda-item${todo.id === selectedId ? ' selected' : ''}`}
              style={{ '--ev': markColor(todo) } as CSSProperties}
              onClick={() => setSelectedId(todo.id)}
            >
              <span className="cal-agenda-bar" />
              <span className="cal-agenda-text">{todo.text}</span>
              <span className="cal-agenda-time">{time ?? L.common.allDay}</span>
            </button>
          ))}
        </div>
        <Sidebar
          todos={todoState}
          planner={planner}
          date={anchor}
          onOpenDate={setAnchor}
        />
        <div className="cal-shortcuts">
          <kbd>C</kbd> {L.common.newEvent} · <kbd>T</kbd> {L.common.today} · <kbd>D</kbd>/<kbd>W</kbd>/<kbd>M</kbd> {L.cal.shortcutView} · <kbd>1</kbd>–<kbd>7</kbd> {L.cal.shortcutDays}
        </div>
      </aside>

      <div className="cal-main">
        <header className="cal-top">
          <button className="cal-btn cal-today-btn" onClick={() => setAnchor(today)} title={L.cal.todayKey}>{L.common.today}</button>
          <button className="cal-icon-btn" onClick={() => shift(-1)} title={L.cal.prev}>‹</button>
          <button className="cal-icon-btn" onClick={() => shift(1)} title={L.cal.next}>›</button>
          <h1 className="cal-title">{title}</h1>
          {window.api.viewFolder && <span className="cal-view-only" title={window.api.viewFolder}>{L.cal.viewOnly}</span>}
          {live && (
            <span className="cal-live-chip" title={L.cal.liveTitle(live.start)}>
              <span className="cal-live-dot" />
              <span className="cal-live-text">
                {L.cal.working} · {live.project} · {L.date.duration(Math.max(0, Math.round((Date.now() - live.startMs) / 60_000)))}
              </span>
            </span>
          )}
          <div className="cal-nav">
            <div className="cal-seg" role="tablist">
              <button className={viewName === 'day' ? 'active' : ''} onClick={() => setView({ kind: 'days', count: 1 })} title="D">{L.cal.viewDay}</button>
              <button className={viewName === 'week' ? 'active' : ''} onClick={() => setView({ kind: 'days', count: 7 })} title="W">{L.cal.viewWeek}</button>
              <button className={viewName === 'month' ? 'active' : ''} onClick={() => setView({ kind: 'month' })} title="M">{L.cal.viewMonth}</button>
              {viewName === 'custom' && view.kind === 'days' && <button className="active">{L.date.days(view.count)}</button>}
            </div>
            {proposals.length > 0 && !selectedProposal && (
              <button className="cal-icon-btn" onClick={() => goProposal(-1)} title={L.proposal.openLatest}>‹</button>
            )}
            {activity.enabled && !window.api.viewFolder && (
              <button
                className="cal-btn"
                onClick={activity.refresh}
                disabled={activity.loading}
                title={L.cal.refreshTitle(getSettings().activityDays)}
              >
                {activity.loading ? L.cal.proposalsLoading : `↻ ${L.cal.proposals}${proposals.length ? ` ${proposals.length}` : ''}`}
              </button>
            )}
          </div>
        </header>

        {view.kind === 'month'
          ? <MonthView {...viewProps} month={anchor.slice(0, 7)} />
          : view.count === 1
            ? <DayStream {...viewProps} proposals={proposals} nowMin={nowMin} anchor={anchor} onAnchor={setAnchor} journals={journals} onSaveJournal={saveJournal} />
            : <TimeGrid {...viewProps} nowMin={nowMin} />}

        {/* 보기 전용이면 고칠 것이 없으니 막대를 두지 않는다 */}
        {!VIEW_ONLY && (
          <CalendarToolbar
            tool={tool}
            onTool={setTool}
            item={panelItem}
            drawColor={drawColor}
            onDrawColor={setDrawColor}
            activity={paintActivity}
            onActivity={setPaintActivity}
            onChange={patch => panelItem && updateTodo(panelItem.id, patch)}
            onDelete={() => { if (panelItem) { removeTodo(panelItem.id); setSelectedId(null) } }}
          />
        )}
      </div>
      {selectedProposal && (
        <ProposalPanel
          proposal={selectedProposal}
          match={proposalMatch}
          index={proposalIndex}
          count={proposals.length}
          onStep={goProposal}
          onAccept={(name, into) => acceptProposal(selectedProposal, name, into)}
          onDismiss={() => dismissProposal(selectedProposal)}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

