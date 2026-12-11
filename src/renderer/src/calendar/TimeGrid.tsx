import { CSSProperties, DragEvent as ReactDragEvent, PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Todo, TODO_DRAG_TYPE, eventColor, taskColor, markColor, shownColor } from '../types/todo'
import { formatMinutes, getCurrentMinutes } from '../utils/date'
import { DraftInput } from './DraftInput'
import { useDayDrag } from './useDayDrag'
import { VIEW_ONLY } from '../hooks/useRecords'
import { TokenTag, typicalOutput } from './TokenTag'
import type { ActivityProposal, UsageByDay } from '../../../shared/claude'
import { PROPOSAL_ID_PREFIX } from '../types/activity'
import { ACTIVITIES, ActivityType, PlannerData, activityRuns, cellKey } from '../types/planner'
import {
  DAY_MINUTES, DEFAULT_DURATION, DRAFT_ID, GAP_ID, Draft, DropTarget, TimedEvent, buildDays, chipJoin, timeRange, withDraft,
} from './model'

const HOUR_H = 48
const SNAP = 15
const CELL = 10  // 플래너의 한 칸 (분)
const DRAG_THRESHOLD = 4
const HOURS = Array.from({ length: 24 }, (_, h) => h)
const TASK_COLOR = 'var(--c-muted)'

// 할 일 목록에서 끌어온 것인지 (다른 글자 끌기와 구분)
export const isTodoDrag = (e: ReactDragEvent) => e.dataTransfer.types.includes(TODO_DRAG_TYPE)

// 막대에서 고른 도구 — 빈 곳을 눌렀을 때 하는 일: 선택(닫기만), 일정 그리기, 플래너 칠하기
export type Tool = 'select' | 'draw' | 'paint'

export const minToPx = (m: number) => (m / 60) * HOUR_H
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const snap = (m: number) => clamp(Math.round(m / SNAP) * SNAP, 0, DAY_MINUTES)

function hourLabel(h: number): string {
  return h === 0 ? '' : L.date.hour(h)
}

type Drag =
  | { kind: 'create'; day: string; anchor: number; cur: number; dismissOnly: boolean }
  | { kind: 'move'; id: string; grab: number; dur: number; day: string; start: number; x0: number; y0: number; moved: boolean }
  | { kind: 'resize'; id: string; day: string; start: number; end: number }
  // 플래너 칠하기 — last: 마지막으로 칠한 칸(분), fill: 칠할 활동 (null 이면 지우는 중)
  | { kind: 'paint'; day: string; last: number; fill: ActivityType | null }

interface Props {
  days: string[]
  todos: Todo[]
  today: string
  nowMin: number
  selectedId: string | null
  draft: Draft | null
  usage: UsageByDay   // Claude Code 날짜별 토큰 사용량
  proposals?: ActivityProposal[]  // 코딩 작업 제안 — 확정 전 블록 (일 보기에서만)
  liveStart?: number              // 지금 Claude Code 로 작업 중이면 오늘 시작한 시각(분) — 오늘 칸에 띠로 그린다
  // 일 보기(DayStream)가 나눠 그릴 때 — 'top': 위에 고정된 날짜·종일 줄만, 'body': 자체 스크롤 없이 펼친 시간표만
  part?: 'top' | 'body'
  tool: Tool
  planner: PlannerData            // 플래너에 칠한 활동 — 칸 왼쪽에 띠로 그리고, 칠하는 도구일 때는 칸 가득
  paintActivity: ActivityType     // 칠하는 도구로 칠할 활동
  onPaint: (day: string, times: string[], activity: ActivityType | null) => void
  onSelect: (id: string | null) => void
  onDraft: (draft: Draft | null) => void
  onCommitDraft: (text: string) => void
  onUpdate: (id: string, patch: Partial<Todo>) => void
  onOpenDay: (date: string) => void
  onMoveDays: (t: Todo, deltaDays: number) => void
  onDropTodo: (id: string, target: DropTarget) => void
}

export function TimeGrid({
  days, todos, today, nowMin, selectedId, draft, onSelect, onDraft, onCommitDraft, onUpdate, onOpenDay, onMoveDays,
  onDropTodo, usage, part, proposals, liveStart, tool, planner, paintActivity, onPaint,
}: Props) {
  const embedded = !!part
  const [editingId, setEditingId] = useState<string | null>(null)  // 두 번 눌러 제목을 고치는 중인 블록
  const [drag, setDrag] = useState<Drag | null>(null)
  // 할 일 목록에서 끌어오는 중 — 놓일 자리 (start: null 이면 종일 줄)
  const [listHover, setListHover] = useState<{ day: string; start: number | null } | null>(null)
  const chipDrag = useDayDrag(t => onSelect(t.id), onMoveDays)
  const scrollRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const colRefs = useRef<Array<HTMLDivElement | null>>([])

  // 드래그 중인 일정·새 일정을 실제 데이터에 겹쳐서 그린다 (저장은 손을 뗄 때 한 번)
  const viewTodos = useMemo(() => {
    let list = todos
    // 제안은 실제 블록과 나란히 자리를 나눠 갖도록 같은 목록에 임시 항목으로 넣는다 (id 머리로 구분)
    if (proposals?.length) {
      list = [...list, ...proposals.map((p): Todo => ({
        id: PROPOSAL_ID_PREFIX + p.id, text: p.name, done: false, date: p.date, start: p.start, end: p.end,
      }))]
    }
    if (drag?.kind === 'move' && drag.moved) {
      list = list.map(t => t.id === drag.id
        ? { ...t, date: drag.day, start: formatMinutes(drag.start), end: formatMinutes(drag.start + drag.dur) }
        : t)
    } else if (drag?.kind === 'resize') {
      list = list.map(t => t.id === drag.id ? { ...t, end: formatMinutes(drag.end) } : t)
    }
    if (listHover?.start != null) {
      return withDraft(list, { date: listHover.day, start: listHover.start, end: Math.min(listHover.start + DEFAULT_DURATION, DAY_MINUTES) })
    }
    if (drag?.kind === 'create' && !drag.dismissOnly) {
      const s = Math.min(drag.anchor, drag.cur)
      return withDraft(list, { date: drag.day, start: s, end: Math.max(drag.anchor, drag.cur, s + SNAP) })
    }
    return withDraft(list, draft)
  }, [todos, drag, draft, listHover, proposals])

  const dayData = useMemo(() => buildDays(viewTodos, days), [viewTodos, days])
  const typical = useMemo(() => typicalOutput(usage), [usage])  // 평소 토큰 사용량 — 많이 쓴 날 강조의 기준

  // 처음 열 때 현재 시각이 위쪽 1/3 쯤 오도록 (쌓여 있을 땐 DayStream 이 맞춘다)
  useEffect(() => {
    const el = scrollRef.current
    if (el && !embedded) el.scrollTop = Math.max(0, minToPx(getCurrentMinutes()) - el.clientHeight / 3)
  }, [])

  // 단축키(C)로 만든 새 일정이 화면 밖이면 보이게 스크롤
  useEffect(() => {
    const el = scrollRef.current
    if (!el || draft?.start == null) return
    if (embedded) {
      gridRef.current?.querySelector('.cal-event.draft')?.scrollIntoView({ block: 'nearest' })
      return
    }
    const top = minToPx(draft.start)
    if (top < el.scrollTop || top + HOUR_H > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, top - el.clientHeight / 3)
    }
  }, [draft?.start, draft?.date])

  const minutesAt = (clientY: number) => {
    const top = gridRef.current!.getBoundingClientRect().top
    return ((clientY - top) / HOUR_H) * 60
  }

  const cellAt = (clientY: number) => clamp(Math.floor(minutesAt(clientY) / CELL) * CELL, 0, DAY_MINUTES - CELL)

  const dayAt = (clientX: number): string => {
    const cols = colRefs.current
    for (let i = 0; i < days.length; i++) {
      const r = cols[i]?.getBoundingClientRect()
      if (r && clientX < r.right) return days[i]
    }
    return days[days.length - 1]
  }

  // ── 포인터: 리스너는 window 에 한 번만 달고, 최신 상태는 ref 로 읽는다 ──
  const handlers = useRef({ move: (_: PointerEvent) => {}, up: () => {} })
  handlers.current.move = (e: PointerEvent) => {
    if (!drag) return
    if (drag.kind === 'paint') {
      // 빨리 끌면 칸을 건너뛰므로 마지막 칸부터 지금 칸까지 모두 칠한다
      const cur = cellAt(e.clientY)
      if (cur === drag.last) return
      const times: string[] = []
      for (let m = Math.min(cur, drag.last); m <= Math.max(cur, drag.last); m += CELL) times.push(cellKey(m))
      onPaint(drag.day, times, drag.fill)
      setDrag({ ...drag, last: cur })
    } else if (drag.kind === 'create') {
      if (drag.dismissOnly) return
      setDrag({ ...drag, cur: snap(minutesAt(e.clientY)) })
    } else if (drag.kind === 'move') {
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_THRESHOLD) return
      const start = clamp(snap(minutesAt(e.clientY) - drag.grab), 0, DAY_MINUTES - drag.dur)
      setDrag({ ...drag, moved: true, start, day: dayAt(e.clientX) })
    } else {
      setDrag({ ...drag, end: Math.max(drag.start + SNAP, snap(minutesAt(e.clientY))) })
    }
  }
  handlers.current.up = () => {
    if (!drag) return
    setDrag(null)
    if (drag.kind === 'paint') return  // 칠하는 대로 이미 저장했다
    if (drag.kind === 'create') {
      if (drag.dismissOnly) return
      let s = Math.min(drag.anchor, drag.cur)
      let e = Math.max(drag.anchor, drag.cur)
      // 그냥 클릭이면 1시간짜리
      if (e - s < SNAP) {
        s = Math.min(drag.anchor, DAY_MINUTES - DEFAULT_DURATION)
        e = s + DEFAULT_DURATION
      }
      onDraft({ date: drag.day, start: s, end: e })
    } else if (drag.kind === 'move') {
      if (!drag.moved) { onSelect(drag.id); return }
      onUpdate(drag.id, { date: drag.day, start: formatMinutes(drag.start), end: formatMinutes(drag.start + drag.dur) })
    } else {
      onUpdate(drag.id, { end: formatMinutes(drag.end) })
    }
  }

  useEffect(() => {
    const move = (e: PointerEvent) => handlers.current.move(e)
    const up = () => handlers.current.up()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])

  // 이미 무언가 선택·입력 중이면 빈 곳 클릭은 닫기만 한다
  const somethingOpen = !!selectedId || !!draft

  const onColPointerDown = (e: ReactPointerEvent, day: string) => {
    if (e.button !== 0) return
    if (somethingOpen) onSelect(null)
    if (VIEW_ONLY) return  // 새 일정을 만들지 않는다
    if (tool === 'paint') {
      // 같은 활동이 칠해진 칸에서 시작하면 지우고, 아니면 칠한다 (사이드바의 플래너와 같다)
      const cell = cellAt(e.clientY)
      const key = cellKey(cell)
      const fill = planner[day]?.actual[key] === paintActivity ? null : paintActivity
      onPaint(day, [key], fill)
      setDrag({ kind: 'paint', day, last: cell, fill })
      return
    }
    const m = clamp(Math.floor(minutesAt(e.clientY) / SNAP) * SNAP, 0, DAY_MINUTES - SNAP)
    // 그리는 도구일 때만 새 일정을 만든다 — 그 밖에는 빈 곳을 누르면 닫기만
    setDrag({ kind: 'create', day, anchor: m, cur: m, dismissOnly: somethingOpen || tool !== 'draw' })
  }

  const onEventPointerDown = (e: ReactPointerEvent, ev: TimedEvent) => {
    if (e.button !== 0 || ev.id === DRAFT_ID) return
    e.stopPropagation()
    // 제안은 옮기지 않고 선택만 — 오른쪽 패널에서 이름을 고쳐 확정하거나 무시한다. 보기 전용이면 무엇이든 선택만
    if (VIEW_ONLY || ev.id.startsWith(PROPOSAL_ID_PREFIX)) { onSelect(ev.id); return }
    setDrag({
      kind: 'move', id: ev.id, day: ev.todo.date!, start: ev.start, dur: ev.end - ev.start,
      grab: minutesAt(e.clientY) - ev.start, x0: e.clientX, y0: e.clientY, moved: false,
    })
  }

  const onResizePointerDown = (e: ReactPointerEvent, ev: TimedEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    setDrag({ kind: 'resize', id: ev.id, day: ev.todo.date!, start: ev.start, end: ev.end })
  }

  const onAllDayPointerDown = (e: ReactPointerEvent, day: string) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return
    if (somethingOpen) { onSelect(null); return }
    if (VIEW_ONLY || tool !== 'draw') return
    // 뒤이은 mousedown 이 방금 뜬 제목 입력칸의 포커스를 빼앗아 바로 취소되지 않게
    e.preventDefault()
    onDraft({ date: day })
  }

  // ── 할 일 목록에서 끌어 놓기 (HTML 드래그) ──
  useEffect(() => {
    const clear = () => setListHover(null)
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
    }
  }, [])

  const hoverList = (e: ReactDragEvent, day: string, start: number | null) => {
    if (!isTodoDrag(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (listHover?.day !== day || listHover.start !== start) setListHover({ day, start })
  }

  const dropList = (e: ReactDragEvent) => {
    if (!isTodoDrag(e) || !listHover) return
    e.preventDefault()
    const id = e.dataTransfer.getData(TODO_DRAG_TYPE)
    setListHover(null)
    onDropTodo(id, { date: listHover.day, start: listHover.start })
  }

  const leaveList = (e: ReactDragEvent) => {
    const next = e.relatedTarget as Node | null
    if (!next || !(e.currentTarget as HTMLElement).contains(next)) setListHover(null)
  }

  const cols = { gridTemplateColumns: `var(--cal-gutter) repeat(${days.length}, minmax(0, 1fr))` }
  const dragging = drag && drag.kind !== 'paint' && (drag.kind !== 'move' || drag.moved) && !(drag.kind === 'create' && drag.dismissOnly)
  const noAllDay = days.every(d => dayData[d].allDay.length === 0)

  return (
    <div className={`cal-timegrid cal-tool-${tool}${embedded ? ' embedded' : ''}${dragging ? ` cal-dragging-${drag!.kind}` : ''}`} onDragLeave={leaveList}>
      {part !== 'body' && <div className="cal-daytop">
        <div className="cal-head" style={cols}>
          <div className="cal-gutter-cell" />
          {days.map(d => {
            const date = new Date(d + 'T00:00:00')
            const dow = date.getDay()
            return (
              <div key={d} className={`cal-dayhead${d === today ? ' today' : ''}${dow === 0 ? ' sun' : ''}`}>
                <span className="cal-dayhead-dow">{L.date.weekdays[dow]}</span>
                <button className="cal-dayhead-num" onClick={() => onOpenDay(d)} title={L.cal.openDay}>{date.getDate()}</button>
                <TokenTag usage={usage[d]} typical={typical} />
              </div>
            )
          })}
        </div>

        <div className={`cal-allday${noAllDay ? ' empty' : ''}`} style={cols}>
          <div className="cal-gutter-cell cal-allday-label">{L.common.allDay}</div>
          {days.map((d, di) => (
            <div
              key={d}
              data-day={d}
              className={`cal-allday-cell${d === today ? ' today' : ''}${chipDrag.overDay === d || (listHover?.day === d && listHover.start === null) ? ' drop-target' : ''}`}
              onPointerDown={e => onAllDayPointerDown(e, d)}
              onDragOver={e => hoverList(e, d, null)}
              onDrop={dropList}
            >
              {dayData[d].allDay.map(t => (
                <AllDayChip
                  key={t.id}
                  todo={t}
                  join={chipJoin(t, d, di === 0, di === days.length - 1)}
                  selected={t.id === selectedId}
                  dragging={chipDrag.draggingId === t.id}
                  onGrab={e => chipDrag.start(e, t, d)}
                  onToggle={() => onUpdate(t.id, { done: !t.done })}
                  onRename={text => onUpdate(t.id, { text })}
                  onCommitDraft={onCommitDraft}
                  onCancelDraft={() => onDraft(null)}
                />
              ))}
            </div>
          ))}
        </div>
      </div>}

      {part !== 'top' && <div className="cal-scroll" ref={scrollRef}>
        <div className="cal-grid" ref={gridRef} style={{ ...cols, height: minToPx(DAY_MINUTES) }}>
          <div className="cal-gutter">
            {HOURS.map(h => (
              <span key={h} className="cal-hour-label" style={{ top: h * HOUR_H }}>{hourLabel(h)}</span>
            ))}
          </div>
          {days.map((d, i) => (
            <div
              key={d}
              ref={el => { colRefs.current[i] = el }}
              data-day={d}
              className={`cal-col${d === today ? ' today' : ''}${chipDrag.overDay === d ? ' drop-target' : ''}`}
              onPointerDown={e => onColPointerDown(e, d)}
              onDragOver={e => hoverList(e, d, clamp(Math.floor(minutesAt(e.clientY) / SNAP) * SNAP, 0, DAY_MINUTES - SNAP))}
              onDrop={dropList}
            >
              {activityRuns(planner[d]?.actual ?? {}).map(r => (
                <div
                  key={r.start}
                  className="cal-plan"
                  style={{ top: minToPx(r.start), height: minToPx(r.end - r.start), background: shownColor(ACTIVITIES.find(a => a.id === r.act)?.color ?? TASK_COLOR) }}
                />
              ))}
              {dayData[d].timed.map(ev => {
                const visual = ev.visualEnd - ev.start
                const height = minToPx(visual)
                // 자정 직전의 짧은 일정은 최소 높이 때문에 하루 밖으로 삐져나가지 않게 위로 당겨 그린다
                const top = minToPx(Math.min(ev.start, DAY_MINUTES - visual))
                const isDraft = ev.id === DRAFT_ID
                const isProposal = ev.id.startsWith(PROPOSAL_ID_PREFIX)
                const isTask = !isDraft && !isProposal && ev.todo.kind !== 'event'
                const picked = isTask ? taskColor(ev.todo) : undefined  // 할 일에 고른 색 — 없으면 회색 블록
                const dragged = !!drag && 'id' in drag && drag.id === ev.id
                const active = ev.id === selectedId || dragged
                // 이미 끝난 것(지금 시각보다 앞)은 흐리게
                const past = !isDraft && (d < today || (d === today && ev.end <= nowMin))
                // 시간은 위치로 보이니 새로 만들거나 끌어 옮기는 동안만 글자로 — 칸이 넓은 일 보기에서는 늘 같이
                const showTime = isDraft || dragged || embedded
                // 제목이 들어갈 줄 수 — 위아래 여백 6px, 줄 높이 15px (CSS 와 맞출 것)
                const lines = Math.max(1, Math.floor((height - 6) / 15) - (showTime && height >= 36 ? 1 : 0))
                return (
                  <div
                    key={ev.id}
                    className={`cal-event${height < 36 ? ' compact' : ''}${height < 16 ? ' tiny' : ''}${active ? ' selected' : ''}${isDraft ? ' draft' : ''}${isTask ? ' task' : ''}${picked ? ' colored' : ''}${isProposal ? ' proposal' : ''}${past ? ' past' : ''}`}
                    style={{
                      top,
                      height,
                      left: `calc(${(ev.col / ev.cols) * 100}% + 2px)`,
                      width: `calc(${100 / ev.cols}% - 4px)`,
                      '--ev': isProposal ? TASK_COLOR : isTask ? picked ?? TASK_COLOR : eventColor(ev.todo),
                      '--lines': lines,
                    } as CSSProperties}
                    title={isDraft ? undefined : `${isProposal ? L.cal.proposalPrefix : ''}${ev.todo.text}\n${timeRange(ev.start, ev.end)}`}
                    onPointerDown={e => onEventPointerDown(e, ev)}
                    onDoubleClick={() => { if (!VIEW_ONLY && !isDraft && !isProposal) setEditingId(ev.id) }}
                  >
                    {isDraft && draft && !listHover
                      ? <DraftInput onCommit={onCommitDraft} onCancel={() => onDraft(null)} />
                      : editingId === ev.id
                        ? <DraftInput initial={ev.todo.text} onCommit={text => { onUpdate(ev.id, { text }); setEditingId(null) }} onCancel={() => setEditingId(null)} />
                      : (
                        <span className="cal-event-title">
                          {isTask && <span className="cal-event-dot" />}
                          {ev.todo.text || (listHover ? L.cal.dropHere : L.common.newEvent)}
                        </span>
                      )}
                    {showTime && <span className="cal-event-time">{timeRange(ev.start, ev.end)}</span>}
                    {!isDraft && !isProposal && <div className="cal-event-resize" onPointerDown={e => onResizePointerDown(e, ev)} />}
                  </div>
                )
              })}
              {d === today && liveStart != null && nowMin > liveStart && (
                <div className="cal-live" style={{ top: minToPx(liveStart), height: minToPx(nowMin - liveStart) }} />
              )}
              {d === today && (
                <div className="cal-now" style={{ top: minToPx(nowMin) }} />
              )}
            </div>
          ))}
        </div>
      </div>}
    </div>
  )
}

interface ChipProps {
  todo: Todo
  selected: boolean
  dragging?: boolean
  time?: string   // 시간을 잡은 항목 (월 보기) — 점으로 표시하고 시간은 툴팁에만
  join?: { prev: boolean; next: boolean }  // 여러 날 일정 — 앞날·뒷날 칩과 이어 그린다
  onGrab: (e: ReactPointerEvent) => void  // 끌기 시작 — 그냥 떼면 선택 (상세 패널)
  onToggle: () => void                    // 할 일 체크
  onRename: (text: string) => void        // 두 번 눌러 그 자리에서 고친 제목
  onCommitDraft: (text: string) => void
  onCancelDraft: () => void
}

// 종일 칸·월 보기에서 같이 쓰는 한 줄짜리 항목 (일정 / 할 일 / 새 일정 입력)
export function AllDayChip({ todo: t, selected, dragging, time, join, onGrab, onToggle, onRename, onCommitDraft, onCancelDraft }: ChipProps) {
  const [editing, setEditing] = useState(false)
  if (t.id === DRAFT_ID) {
    return (
      <div className="cal-chip cal-chip-event cal-chip-draft" style={{ '--ev': eventColor(t) } as CSSProperties}>
        <DraftInput onCommit={onCommitDraft} onCancel={onCancelDraft} />
      </div>
    )
  }
  if (t.id.startsWith(GAP_ID)) return <div className="cal-chip cal-chip-gap" />
  const startEdit = () => { if (!VIEW_ONLY) setEditing(true) }
  const editor = <DraftInput initial={t.text} onCommit={text => { onRename(text); setEditing(false) }} onCancel={() => setEditing(false)} />
  const drag = dragging ? ' dragging' : ''
  // 일정, 그리고 시간을 잡은 할 일(일정처럼 본다 — 체크 없이 점)
  if (t.kind === 'event' || time) {
    return (
      <div
        className={`cal-chip cal-chip-event${time ? ' timed' : ''}${join?.prev ? ' join-prev' : ''}${join?.next ? ' join-next' : ''}${selected ? ' selected' : ''}${drag}`}
        style={{ '--ev': markColor(t) } as CSSProperties}
        title={time ? `${t.text}\n${time}` : t.text}
        onPointerDown={onGrab}
        onDoubleClick={startEdit}
      >
        {editing ? editor : t.text}
      </div>
    )
  }
  return (
    <div className={`cal-chip cal-chip-task${t.done ? ' done' : ''}${selected ? ' selected' : ''}${drag}`} title={t.text} onPointerDown={onGrab} onDoubleClick={startEdit}>
      <span
        className="cal-chip-check"
        onPointerDown={e => e.stopPropagation()}
        onClick={onToggle}
        title={t.done ? L.cal.markUndone : L.cal.markDone}
      />
      {editing ? editor : <span className="cal-chip-text">{t.text}</span>}
    </div>
  )
}
