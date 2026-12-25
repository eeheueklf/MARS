import { CSSProperties, Fragment, DragEvent as ReactDragEvent, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Todo, TODO_DRAG_TYPE, eventColor, taskColor, markColor, offFocus } from '../types/todo'
import { addDays, formatMinutes, getCurrentMinutes } from '../utils/date'
import { Icon } from '../components/Icon'
import { Planet } from '../components/Planet'
import { DraftInput } from './DraftInput'
import { useDayDrag } from './useDayDrag'
import { VIEW_ONLY } from '../hooks/useRecords'
import { DayCard } from './DayCard'
import { TokenTag, typicalOutput } from './TokenTag'
import type { ActivityProposal, UsageByDay } from '../../../shared/claude'
import { PROPOSAL_ID_PREFIX } from '../types/activity'
import { useHolidayName } from '../hooks/useSettings'
import { MIN_VISUAL_MINUTES } from './layout'
import {
  DAY_MINUTES, DEFAULT_DURATION, DRAFT_ID, GAP_ID, Draft, DropTarget, Landed, TimedEvent, buildDays, chipJoin, chipRun, endTime, isMultiDay, landClass, lastDayOf, resizeEnd, resizeStart, shortTime, startPatch, stretchTo, timeRange, timeSpan, withDraft,
} from './model'

const HOUR_H = 48
const SNAP = 15
const PLANET = 36  // 지금 시각에 앉은 행성의 크기 (px)
const DRAG_THRESHOLD = 4
const TASKS_OPEN_KEY = 'cal-allday-tasks'
const ITEMS_SHUT_KEY = 'cal-items-shut'
const HOURS = Array.from({ length: 24 }, (_, h) => h)

// 할 일 목록에서 끌어온 것인지 (다른 글자 끌기와 구분)
export const isTodoDrag = (e: ReactDragEvent) => e.dataTransfer.types.includes(TODO_DRAG_TYPE)

const minToPx = (m: number) => (m / 60) * HOUR_H
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const nearest = (m: number) => Math.round(m / SNAP) * SNAP  // 하루 밖(음수·1440 초과)도 그대로
const snap = (m: number) => clamp(nearest(m), 0, DAY_MINUTES)

// 0시는 맨 위라 글자가 잘리니 적지 않는다
const hourLabel = (h: number) => h === 0 ? '' : L.date.hour(h)

// 칩·블록의 키보드 — Enter·Space 로 고르고, 이미 고른 것에서 Enter 면 제목을 고친다 (두 번 누르기와 같다).
// 안에 든 입력칸에서 올라온 키는 받지 않는다
const chipKeys = (selected: boolean, onSelect: () => void, onEdit?: () => void) => (e: ReactKeyboardEvent) => {
  if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return
  if (e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  if (e.repeat) return
  if (selected && onEdit && e.key === 'Enter') onEdit()
  else onSelect()
}

// 제목 고치기를 키보드로 끝냈으면 포커스를 고치던 칩으로 돌려준다 (바깥을 눌러 끝냈으면 포커스가 이미 입력칸을 떠났다)
const refocusChip = () => document.activeElement?.closest<HTMLElement>('[tabindex]')?.focus()

// 끌기 — move·resize 의 start·end 는 일정이 시작하는 날(day) 0시부터 센 분 (자정을 넘기면 end 가 1440 을 넘는다).
// tail: 자정을 넘겨 온 다음 날 조각을 잡았다 — 포인터가 있는 칸은 시작한 날의 다음 날이다
type Drag =
  | { kind: 'create'; day: string; anchor: number; cur: number; dismissOnly: boolean }
  | { kind: 'move'; id: string; grab: number; dur: number; day: string; start: number; x0: number; y0: number; moved: boolean; tail: boolean; over: boolean; copy: boolean }
  | { kind: 'resize'; edge: 'start' | 'end'; id: string; day: string; start: number; end: number; x0: number; y0: number; moved: boolean; tail: boolean }

// 블록을 끌어 옮긴 자리
const movePatch = (d: Extract<Drag, { kind: 'move' }>): Partial<Todo> =>
  ({ date: d.day, start: formatMinutes(d.start), end: endTime(d.start + d.dur) })

// Ctrl 을 누르고 끄는 동안 미리 그리는 복제본의 id
const COPY_ID = '__copy__'

// 위·아래 끝을 끌어 바뀐 값
const resizePatch = (d: Extract<Drag, { kind: 'resize' }>): Partial<Todo> =>
  d.edge === 'start' ? startPatch(d.day, d.start, d.end) : { end: endTime(d.end) }

interface Props {
  days: string[]
  todos: Todo[]
  today: string
  nowMin: number
  selectedId: string | null
  focusColor: string | null   // 걸러 보는 색 — 다른 색은 흐리게
  draft: Draft | null
  newColor?: string           // 막대에서 골라 둔 색 — 끌어서 그리는 동안에도 이 색으로 (없으면 기본 색)
  usage: UsageByDay   // Claude Code 날짜별 토큰 사용량
  proposals?: ActivityProposal[]  // 코딩 작업 제안 — 확정 전 블록 (2일 보기에서만)
  works?: Map<string, Todo[]>     // 합쳐 그린 작업 블록의 id → 그 안의 블록들 (주 보기에서만, mergeWorks)
  liveStart?: number              // 지금 Claude Code 로 작업 중이면 오늘 시작한 시각(분) — 오늘 칸에 띠로 그린다
  planet: { filled: number; happy: boolean; working: boolean; hops: number }  // 지금 시각에 앉은 행성 — hops 가 바뀔 때마다 폴짝 뛴다
  pickedDay?: string                       // 2일 보기 — 옆 칸에 일기를 보여 주는 날. 날짜를 누르면 onOpenDay 가 이 날을 바꾼다
  focus?: { min: number; n: number }       // n 이 바뀔 때마다 min 시각이 보이게 스크롤한다 (제안 열기). 이미 화면 안이면 그대로
  onSelect: (id: string | null) => void
  onDraft: (draft: Draft | null) => void
  onCommitDraft: (text: string) => void
  landed: Landed
  onUpdate: (id: string, patch: Partial<Todo>) => void
  onOpenDay: (date: string) => void
  onMoveDays: (t: Todo, deltaDays: number, copy: boolean) => void
  onCopy: (id: string, patch: Partial<Todo>) => void
  onStretch: (t: Todo, end: string) => void
  onDropTodo: (id: string, target: DropTarget) => void
  childrenOf: (id: string) => Todo[]       // 시간을 잡은 할 일의 하위 할 일 — 블록 안에 적는다
  onToggleTodo: (id: string) => void       // 하위 할 일 체크
}

export function TimeGrid({
  days, todos, today, nowMin, selectedId, focusColor, draft, newColor, onSelect, onDraft, onCommitDraft, onUpdate, onOpenDay, onMoveDays, onCopy, onStretch,
  onDropTodo, childrenOf, onToggleTodo, usage, proposals, works, liveStart, planet, landed, pickedDay, focus,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)  // 두 번 눌러 제목을 고치는 중인 블록 (자정을 넘겨 온 조각이면 id 뒤에 ':tail')
  const [drag, setDrag] = useState<Drag | null>(null)
  // 종일 줄의 할 일을 펼쳤나 — 둘 이상인 날은 '할 일 N개' 한 줄로 접어 시간표 자리를 남긴다 (사이드바에 같은 목록이 있다)
  const [tasksOpen, setTasksOpen] = useState(() => localStorage.getItem(TASKS_OPEN_KEY) === '1')
  const toggleTasks = () => {
    setTasksOpen(!tasksOpen)
    try { localStorage.setItem(TASKS_OPEN_KEY, tasksOpen ? '0' : '1') } catch { /* 저장 못 해도 동작엔 지장 없음 */ }
  }
  // 하위 항목을 접어 둔 종일 일정들 — 처음에는 펼쳐 둔다. 여러 날 일정은 막대가 이어져야 해서 펼치지 않는다 (수만 적고, 목록은 요약 카드에)
  const [itemsShut, setItemsShut] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(ITEMS_SHUT_KEY) ?? '[]')
      return Array.isArray(v) ? v : []
    } catch { return [] }
  })
  const toggleItems = (id: string) => {
    const next = itemsShut.includes(id) ? itemsShut.filter(x => x !== id) : [...itemsShut, id].slice(-200)
    setItemsShut(next)
    try { localStorage.setItem(ITEMS_SHUT_KEY, JSON.stringify(next)) } catch { /* 저장 못 해도 동작엔 지장 없음 */ }
  }
  const canUnfold = (t: Todo) => t.kind === 'event' && !t.start && !!t.items?.length && !isMultiDay(t)
  const unfolded = (t: Todo) => canUnfold(t) && !itemsShut.includes(t.id)
  // 할 일 목록에서 끌어오는 중 — 놓일 자리 (start: null 이면 종일 줄)
  const [listHover, setListHover] = useState<{ day: string; start: number | null } | null>(null)
  // 합친 작업 블록을 눌러 옆에 펼친 목록 — 그 안의 블록은 여기서 고른다
  const [card, setCard] = useState<{ id: string; day: string; opener: HTMLElement } | null>(null)
  const toggleCard = (id: string, day: string, opener: HTMLElement) => setCard(c => c?.id === id ? null : { id, day, opener })
  const cardWorks = card && works?.get(card.id)
  useEffect(() => { if (card && !cardWorks) setCard(null) }, [card, cardWorks])  // 날을 옮기거나 지워 더는 합쳐지지 않는다
  useEffect(() => setCard(null), [days])
  // 목록을 닫으려고 누른 것이 그 자리에 새 일정을 만들지 않게, 닫은 누름을 적어 둔다
  const closedBy = useRef<number | undefined>(undefined)
  const closeCard = () => { closedBy.current = window.event?.timeStamp; setCard(null) }
  const chipDrag = useDayDrag(t => onSelect(t.id), onMoveDays, onStretch)
  const scrollRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  // 행성이 뛰는 사이 또 끝내면 처음부터 다시 뛴다
  const hopRef = useRef<HTMLDivElement>(null)
  useEffect(() => hopRef.current?.getAnimations().forEach(a => { a.currentTime = 0 }), [planet.hops])
  const colRefs = useRef<Array<HTMLDivElement | null>>([])

  // 드래그 중인 일정·새 일정을 실제 데이터에 겹쳐서 그린다 (저장은 손을 뗄 때 한 번)
  const viewTodos = useMemo(() => {
    let list = todos
    // 끝 날짜를 끌어 바꾸는 중인 종일 일정
    if (chipDrag.stretchId) list = list.map(t => t.id === chipDrag.stretchId ? stretchTo(t, chipDrag.stretchEnd!) : t)
    // 제안은 실제 블록과 나란히 자리를 나눠 갖도록 같은 목록에 임시 항목으로 넣는다 (id 머리로 구분)
    if (proposals?.length) {
      list = [...list, ...proposals.map((p): Todo => ({
        id: PROPOSAL_ID_PREFIX + p.id, text: p.name, done: false, date: p.date, start: p.start, end: p.end,
      }))]
    }
    if (drag?.kind === 'move' && drag.moved) {
      // 복제하는 중이면 원래 것은 그대로 두고 하나를 더 그린다
      list = list.flatMap(t => t.id !== drag.id ? [t] : drag.copy ? [t, { ...t, id: COPY_ID, ...movePatch(drag) }] : [{ ...t, ...movePatch(drag) }])
    } else if (drag?.kind === 'resize' && drag.moved) {
      list = list.map(t => t.id === drag.id ? { ...t, ...resizePatch(drag) } : t)
    }
    if (listHover?.start != null) {
      return withDraft(list, { date: listHover.day, start: listHover.start, end: Math.min(listHover.start + DEFAULT_DURATION, DAY_MINUTES) })
    }
    if (drag?.kind === 'create' && !drag.dismissOnly) {
      const s = Math.min(drag.anchor, drag.cur)
      return withDraft(list, { date: drag.day, start: s, end: Math.max(drag.anchor, drag.cur, s + SNAP), color: newColor })
    }
    return withDraft(list, draft)
  }, [todos, drag, draft, newColor, listHover, proposals, chipDrag.stretchId, chipDrag.stretchEnd])

  const dayData = useMemo(() => buildDays(viewTodos, days, unfolded), [viewTodos, days, itemsShut])
  const typical = useMemo(() => typicalOutput(usage), [usage])  // 평소 토큰 사용량 — 많이 쓴 날 강조의 기준

  // 처음 열 때 현재 시각이 위쪽 1/3 쯤 오도록
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = Math.max(0, minToPx(getCurrentMinutes()) - el.clientHeight / 3)
  }, [])

  // 시각이 화면 밖이면 보이게 스크롤
  const reveal = (min: number) => {
    const el = scrollRef.current
    if (!el) return
    const top = minToPx(min)
    if (top < el.scrollTop || top + HOUR_H > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, top - el.clientHeight / 3)
    }
  }
  // 새 일정 입력 칸, 연 제안
  useEffect(() => { if (draft?.start != null) reveal(draft.start) }, [draft?.start, draft?.date])
  useEffect(() => { if (focus) reveal(focus.min) }, [focus?.n])

  const minutesAt = (clientY: number) => {
    const top = gridRef.current!.getBoundingClientRect().top
    return ((clientY - top) / HOUR_H) * 60
  }

  const dayAt = (clientX: number): string => {
    const cols = colRefs.current
    for (let i = 0; i < days.length; i++) {
      const r = cols[i]?.getBoundingClientRect()
      if (r && clientX < r.right) return days[i]
    }
    return days[days.length - 1]
  }

  // ── 포인터: 리스너는 window 에 한 번만 달고, 최신 상태는 ref 로 읽는다 ──
  const handlers = useRef({ move: (_: PointerEvent) => {}, up: (_: PointerEvent) => {}, key: (_: KeyboardEvent) => {} })
  handlers.current.move = (e: PointerEvent) => {
    if (!drag) return
    // 살짝 흔들린 누름은 끌기로 치지 않는다
    if ('moved' in drag && !drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_THRESHOLD) return
    const tailOff = 'tail' in drag && drag.tail ? DAY_MINUTES : 0
    if (drag.kind === 'create') {
      if (drag.dismissOnly) return
      setDrag({ ...drag, cur: snap(minutesAt(e.clientY)) })
    } else if (drag.kind === 'move') {
      const at = nearest(minutesAt(e.clientY) - drag.grab)  // 이 시간표의 날 0시부터 센 시작 시각
      // 하루 안에서만 (이미 자정을 넘기던 것은 넘긴 채로 옮길 수 있다)
      const start = clamp(at + tailOff, 0, DAY_MINUTES - (drag.over ? SNAP : drag.dur))
      setDrag({ ...drag, moved: true, copy: e.ctrlKey, start, day: addDays(dayAt(e.clientX), tailOff ? -1 : 0) })
    } else {
      const at = nearest(minutesAt(e.clientY))
      const over = dayAt(e.clientX)
      setDrag(drag.edge === 'start'
        ? { ...drag, moved: true, start: resizeStart(drag.end, at, SNAP, over.localeCompare(drag.day)) }
        : { ...drag, moved: true, end: resizeEnd(drag.start, at, SNAP, over > drag.day, drag.tail) })
    }
  }
  // 끄는 도중에 Ctrl 을 누르거나 떼면 바로 바뀐다
  handlers.current.key = e => {
    if (drag?.kind === 'move' && e.key === 'Control') setDrag({ ...drag, copy: e.type === 'keydown' })
  }
  handlers.current.up = e => {
    if (!drag) return
    setDrag(null)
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
    } else if (!drag.moved) {
      onSelect(drag.id)
    } else if (drag.kind === 'move') {
      const from = todos.find(t => t.id === drag.id)
      if (!e.ctrlKey) onUpdate(drag.id, movePatch(drag))
      // 제자리에 놓은 것은 그만둔 것으로 본다
      else if (from?.date !== drag.day || from.start !== formatMinutes(drag.start)) onCopy(drag.id, movePatch(drag))
    } else {
      onUpdate(drag.id, resizePatch(drag))
    }
  }
  useEffect(() => {
    const move = (e: PointerEvent) => handlers.current.move(e)
    const up = (e: PointerEvent) => handlers.current.up(e)
    const key = (e: KeyboardEvent) => handlers.current.key(e)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])

  // 이미 무언가 선택·입력 중이면 빈 곳 클릭은 닫기만 한다
  const somethingOpen = !!selectedId || !!draft

  const onColPointerDown = (e: ReactPointerEvent, day: string) => {
    if (e.button !== 0 || closedBy.current === e.timeStamp) return
    if (somethingOpen) onSelect(null)
    if (VIEW_ONLY) return  // 새 일정을 만들지 않는다
    const m = clamp(Math.floor(minutesAt(e.clientY) / SNAP) * SNAP, 0, DAY_MINUTES - SNAP)
    setDrag({ kind: 'create', day, anchor: m, cur: m, dismissOnly: somethingOpen })
  }

  const onEventPointerDown = (e: ReactPointerEvent, ev: TimedEvent) => {
    if (e.button !== 0 || ev.id === DRAFT_ID) return
    e.stopPropagation()
    if (works?.has(ev.id)) return  // 합친 블록은 끌지 않는다 — 누르면 목록이 펼쳐진다 (onClick)
    // 제안은 옮기지 않고 선택만 — 오른쪽 패널에서 이름을 고쳐 확정하거나 무시한다. 보기 전용이면 무엇이든 선택만
    if (VIEW_ONLY || ev.id.startsWith(PROPOSAL_ID_PREFIX)) { onSelect(ev.id); return }
    setDrag({
      kind: 'move', id: ev.id, day: ev.todo.date!, start: ev.from, dur: ev.to - ev.from,
      // 다음 날 조각을 잡았으면 일정의 시작은 이 칸의 0시보다 앞이다
      grab: minutesAt(e.clientY) - (ev.tail ? ev.from - DAY_MINUTES : ev.from),
      x0: e.clientX, y0: e.clientY, moved: false, copy: false, tail: !!ev.tail, over: ev.to > DAY_MINUTES,
    })
  }

  const onResizePointerDown = (e: ReactPointerEvent, ev: TimedEvent, edge: 'start' | 'end') => {
    if (e.button !== 0) return
    e.stopPropagation()
    setDrag({ kind: 'resize', edge, id: ev.id, day: ev.todo.date!, start: ev.from, end: ev.to, x0: e.clientX, y0: e.clientY, moved: false, tail: !!ev.tail })
  }

  const onAllDayPointerDown = (e: ReactPointerEvent, day: string) => {
    if (e.button !== 0 || e.target !== e.currentTarget || closedBy.current === e.timeStamp) return
    if (somethingOpen) { onSelect(null); return }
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
  const showNow = days.includes(today)
  const holidayName = useHolidayName()
  const copying = chipDrag.copying || (drag?.kind === 'move' && drag.moved && drag.copy)
  const dragging = drag && (drag.kind === 'create' ? !drag.dismissOnly : drag.moved)

  return (
    <div className={`cal-timegrid${dragging ? ` cal-dragging-${drag!.kind}` : ''}${copying ? ' cal-dragging-copy' : ''}`} onDragLeave={leaveList}>
      <div className="cal-daytop">
        <div className="cal-head" style={cols}>
          <div className="cal-gutter-cell" />
          {days.map(d => {
            const date = new Date(d + 'T00:00:00')
            const dow = date.getDay()
            const holiday = holidayName(d)
            return (
              <div key={d} className={`cal-dayhead${d === today ? ' today' : ''}${dow === 0 || holiday ? ' sun' : ''}${d === pickedDay ? ' picked' : ''}`}>
                <span className="cal-dayhead-dow">{L.date.weekdays[dow]}</span>
                <button className="cal-dayhead-num" onClick={() => onOpenDay(d)} title={[holiday, pickedDay ? L.cal.pickDay : L.cal.openDay].filter(Boolean).join('\n')} aria-pressed={pickedDay ? d === pickedDay : undefined}>{date.getDate()}</button>
                {holiday && <span className="cal-holiday" title={holiday}>{holiday}</span>}
                <TokenTag usage={usage[d]} typical={typical} />
              </div>
            )
          })}
        </div>

        <div className="cal-allday" style={cols}>
          <div className="cal-gutter-cell cal-allday-label">{L.common.allDay}</div>
          {days.map((d, di) => (
            <div
              key={d}
              data-day={d}
              className={`cal-allday-cell${chipDrag.overDay === d || (listHover?.day === d && listHover.start === null) ? ' drop-target' : ''}`}
              onPointerDown={e => onAllDayPointerDown(e, d)}
              onDragOver={e => hoverList(e, d, null)}
              onDrop={dropList}
            >
              {allDayRows(dayData[d].allDay, tasksOpen, selectedId).map(t => Array.isArray(t) ? (
                <button key="tasks" className="cal-chip cal-chip-fold" onClick={toggleTasks} aria-expanded={tasksOpen}>
                  <Icon name={tasksOpen ? 'down' : 'right'} size={12} />
                  <span className="cal-chip-text">{L.cal.taskCount(t.length, t.filter(x => x.done).length)}</span>
                </button>
              ) : (
                <Fragment key={t.id}>
                <AllDayChip
                  todo={t}
                  join={chipJoin(t, d, di === 0, di === days.length - 1)}
                  run={chipRun(t, d, days[0], days[days.length - 1])}
                  selected={t.id === selectedId}
                  dim={offFocus(t, focusColor)}
                  dragging={chipDrag.draggingId === t.id}
                  landClass={landClass(landed, t.id)}
                  fold={canUnfold(t) ? { open: unfolded(t), onToggle: () => toggleItems(t.id) } : undefined}
                  onSelect={() => onSelect(t.id)}
                  onGrab={e => chipDrag.start(e, t, d)}
                  onStretch={lastDayOf(t) === d ? e => chipDrag.startStretch(e, t) : undefined}
                  onToggle={() => onUpdate(t.id, { done: !t.done })}
                  onRename={text => onUpdate(t.id, { text })}
                  onCommitDraft={onCommitDraft}
                  onCancelDraft={() => onDraft(null)}
                />
                {unfolded(t) && (
                  // 항목을 눌러도 그 일정을 누른 것으로
                  <ul
                    className={`cal-chip-items${chipDrag.draggingId === t.id ? ' dragging' : ''}${offFocus(t, focusColor) && t.id !== selectedId ? ' dim' : ''}`}
                    style={{ '--ev': eventColor(t) } as CSSProperties}
                    onPointerDown={e => chipDrag.start(e, t, d)}
                  >
                    {t.items!.map((name, i) => <li key={i} title={name}>{name}</li>)}
                  </ul>
                )}
                </Fragment>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="cal-scroll" ref={scrollRef} onScroll={() => card && setCard(null)}>
        <div className="cal-grid" ref={gridRef} style={{ ...cols, height: minToPx(DAY_MINUTES) }}>
          <div className="cal-gutter">
            {HOURS.map(h => (
              // 지금 시각과 겹치는 시간 글자는 비켜 준다
              !(showNow && Math.abs(h * 60 - nowMin) < 18) && <span key={h} className="cal-hour-label" style={{ top: h * HOUR_H }}>{hourLabel(h)}</span>
            ))}
            {showNow && <span className="cal-now-time" style={{ top: minToPx(nowMin) }}>{shortTime(nowMin)}</span>}
          </div>
          {showNow && <div className="cal-now-week" style={{ top: minToPx(nowMin) }} />}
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
              {dayData[d].timed.map(ev => {
                // 자정 직전에 시작해 다음 날로 넘어가는 일정의 앞 조각도 글자가 보일 만큼은 그린다
                const visual = Math.max(ev.visualEnd - ev.start, ev.more ? MIN_VISUAL_MINUTES : 0)
                const height = minToPx(visual)
                // 자정 직전의 짧은 일정은 최소 높이 때문에 하루 밖으로 삐져나가지 않게 위로 당겨 그린다
                const top = minToPx(Math.min(ev.start, DAY_MINUTES - visual))
                const isDraft = ev.id === DRAFT_ID
                const isProposal = ev.id.startsWith(PROPOSAL_ID_PREFIX)
                const estimated = isProposal && proposals?.some(p => p.estimated && PROPOSAL_ID_PREFIX + p.id === ev.id)
                const isTask = !isDraft && !isProposal && ev.todo.kind !== 'event'
                const dragged = !!drag && 'id' in drag && ev.id === (drag.kind === 'move' && drag.moved && drag.copy ? COPY_ID : drag.id)
                const group = works?.get(ev.id)  // 합쳐 그린 작업들
                const active = (group ? group.some(t => t.id === selectedId) : ev.id === selectedId) || dragged
                // 이미 끝난 것(지금 시각보다 앞)은 흐리게
                // 걸러 보는 색이 아니면 흐리게 (제안은 시간 블록의 색으로 본다)
                const dim = !isDraft && !active && offFocus(ev.todo, focusColor)
                const past = !isDraft && (d < today || (d === today && ev.end <= nowMin))
                // 시간은 위치로 보이니 새로 만들거나 끌어 옮기는 동안만 글자로
                const editKey = ev.id + (ev.tail ? ':tail' : '')
                const editing = editingId === editKey
                const startEdit = VIEW_ONLY || isDraft || isProposal || group ? undefined : () => setEditingId(editKey)
                const endEdit = () => { refocusChip(); setEditingId(null) }
                const showTime = isDraft || dragged
                // 제목이 들어갈 줄 수 — 위아래 여백 6px, 줄 높이 15px (CSS 와 맞출 것)
                const lines = Math.max(1, Math.floor((height - 6) / 15) - (showTime && height >= 36 ? 1 : 0))
                // 하위 할 일, 일정이면 하위 항목(체크 없이) — 제목 한 줄을 남기고 들어가는 만큼, 다 못 적으면 마지막 줄에 남은 수. 낮은 블록에는 끝낸 수만
                const subs: Pick<Todo, 'id' | 'text' | 'done'>[] = ev.tail ? [] : isTask ? childrenOf(ev.id) : (ev.todo.items ?? []).map((text, i) => ({ id: String(i), text, done: false }))
                const room = height < 36 || editing ? 0 : lines - 1
                const subsShown = subs.length <= room ? subs : subs.slice(0, Math.max(0, room - 1))
                const subRows = subs.length <= room ? subs.length : room
                return (
                  <div
                    key={ev.id}
                    className={`cal-event${height < 36 ? ' compact' : ''}${height < 16 ? ' tiny' : ''}${active ? ' selected' : ''}${isDraft ? ' draft' : ''}${isTask ? ' task' : ''}${isProposal ? ' proposal' : ''}${past ? ' past' : ''}${dim ? ' dim' : ''}${ev.tail ? ' cont-prev' : ''}${ev.more ? ' cont-next' : ''}${group ? group.map(t => landClass(landed, t.id)).find(Boolean) ?? '' : landClass(landed, ev.id)}`}
                    style={{
                      top,
                      height,
                      left: `calc(${(ev.col / ev.cols) * 100}% + 2px)`,
                      width: `calc(${100 / ev.cols}% - 4px)`,
                      '--ev': isTask || isProposal ? taskColor(ev.todo) : eventColor(ev.todo),  // 제안도 시간 블록의 색 (고르지 않았으니 첫 색)
                      '--lines': lines - subRows,
                    } as CSSProperties}
                    data-card={isDraft ? undefined : ev.id}
                    aria-label={isDraft || editing ? undefined : `${isProposal ? L.cal.proposalPrefix : ''}${ev.todo.text}, ${timeRange(ev.from, ev.to)}${estimated ? `, ${L.proposal.estimated}` : ''}`}
                    onPointerDown={e => onEventPointerDown(e, ev)}
                    onClick={group && (e => toggleCard(ev.id, d, e.currentTarget))}
                    onDoubleClick={startEdit}
                    tabIndex={isDraft ? undefined : 0}
                    role={isDraft || editing ? undefined : 'button'}
                    aria-pressed={isDraft || editing || group ? undefined : ev.id === selectedId}
                    aria-haspopup={group && 'dialog'}
                    aria-expanded={group && card?.id === ev.id}
                    onKeyDown={isDraft ? undefined : group ? e => chipKeys(false, () => toggleCard(ev.id, d, e.currentTarget))(e) : chipKeys(ev.id === selectedId, () => onSelect(ev.id), startEdit)}
                  >
                    {isDraft && draft && !listHover
                      ? <DraftInput onCommit={onCommitDraft} onCancel={() => onDraft(null)} />
                      : editing
                        ? <DraftInput multiline initial={ev.todo.text} onCommit={text => { onUpdate(ev.id, { text }); endEdit() }} onCancel={endEdit} />
                      : (
                        <span className="cal-event-title">
                          {isTask && <span className="cal-event-dot" />}
                          {ev.todo.text || (listHover ? L.cal.dropHere : L.common.newEvent)}
                          {estimated && <span className="cal-event-subcount"> · {L.proposal.estimated}</span>}
                          {subs.length > 0 && subRows === 0 && <span className="cal-event-subcount"> {isTask && `${subs.filter(c => c.done).length}/`}{subs.length}</span>}
                        </span>
                      )}
                    {subRows > 0 && (
                      <ul className="cal-event-subs">
                        {subsShown.map(c => (
                          <li key={c.id} className={c.done ? 'done' : undefined}>
                            {isTask && <span
                              className="cal-chip-check"
                              role="checkbox"
                              aria-checked={c.done}
                              aria-label={c.text}
                              aria-disabled={VIEW_ONLY || undefined}
                              tabIndex={VIEW_ONLY ? undefined : 0}
                              title={c.done ? L.cal.markUndone : L.cal.markDone}
                              onPointerDown={e => e.stopPropagation()}
                              onDoubleClick={e => e.stopPropagation()}
                              onClick={() => onToggleTodo(c.id)}
                              onKeyDown={chipKeys(false, () => onToggleTodo(c.id))}
                            />}
                            <span className="cal-event-sub">{c.text}</span>
                          </li>
                        ))}
                        {subsShown.length < subs.length && <li>{L.cal.more(subs.length - subsShown.length)}</li>}
                      </ul>
                    )}
                    {showTime && <span className="cal-event-time">{timeRange(ev.from, ev.to)}</span>}
                    {!isDraft && !isProposal && !group && !ev.tail && !editing && <div className="cal-event-resize top" onPointerDown={e => onResizePointerDown(e, ev, 'start')} />}
                    {!isDraft && !isProposal && !group && !ev.more && <div className="cal-event-resize" onPointerDown={e => onResizePointerDown(e, ev, 'end')} />}
                  </div>
                )
              })}
              {d === today && liveStart != null && nowMin > liveStart && (
                <div className="cal-live" style={{ top: minToPx(liveStart), height: minToPx(nowMin - liveStart) }} />
              )}
              {d === today && (
                <div className="cal-now" style={{ top: minToPx(nowMin) }} />
              )}
              {d === today && (
                // 자정 직후에는 시간표 위로 잘리지 않게 내려앉는다
                <div className="cal-planet" style={{ top: Math.max(PLANET, minToPx(nowMin)) }}>
                  <div ref={hopRef} className={planet.happy ? 'hop' : undefined}>
                    <Planet filled={planet.filled} happy={planet.happy} working={planet.working} size={PLANET} />
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      {card && cardWorks && (
        <DayCard
          key={card.id}
          day={card.day}
          opener={card.opener}
          items={cardWorks.map(todo => {
            const { start, end } = timeSpan({ start: todo.start!, end: todo.end })
            return { todo, time: timeRange(start, end) }
          })}
          selectedId={selectedId}
          focusColor={focusColor}
          onSelect={onSelect}
          onUpdate={onUpdate}
          onOpenDay={onOpenDay}
          onClose={closeCard}
        />
      )}
    </div>
  )
}

// 종일 칸에 그릴 줄 — 할 일이 둘 이상이면 그 앞에 묶음 한 줄(배열)을 두고, 접었으면 할 일은 뺀다.
// 고른 할 일은 접어도 남긴다 (검색으로 찾아온 것이 안 보이지 않게)
function allDayRows(items: Todo[], open: boolean, selectedId: string | null): (Todo | Todo[])[] {
  const tasks = items.filter(t => t.kind !== 'event')
  if (tasks.length < 2) return items
  return [...items.filter(t => t.kind === 'event'), tasks, ...(open ? tasks : tasks.filter(t => t.id === selectedId))]
}

interface ChipProps {
  todo: Todo
  selected: boolean
  dim?: boolean   // 걸러 보는 색이 아니다 — 흐리게 (선택한 것은 빼고)
  dragging?: boolean
  landClass?: string  // 방금 자리를 잡았으면 움직임을 거는 클래스
  time?: string   // 시간을 잡은 항목 (월 보기) — 점으로 표시하고 시간은 툴팁에만
  join?: { prev: boolean; next: boolean }  // 여러 날 일정 — 앞날·뒷날 칩과 이어 그린다
  run?: { k: number; n: number }           // 여러 날 일정 — 이어진 막대의 몇 번째 칸인지, 막대가 몇 칸인지 (제목을 막대 너비에 걸쳐 적는다)
  fold?: { open: boolean; onToggle: () => void }  // 하위 항목을 펼치고 접는 화살표 (종일 칸의 하루짜리 일정)
  onSelect: () => void                    // 키보드로 고르기 (마우스는 onGrab 이 맡는다)
  onGrab: (e: ReactPointerEvent) => void  // 끌기 시작 — 그냥 떼면 선택 (상세 패널)
  onStretch?: (e: ReactPointerEvent) => void  // 종일 일정의 마지막 날 칩 — 오른쪽 끝을 끌어 끝 날짜를 바꾼다
  onToggle: () => void                    // 할 일 체크
  onRename: (text: string) => void        // 두 번 눌러 그 자리에서 고친 제목
  onCommitDraft: (text: string) => void
  onCancelDraft: () => void
}

// 종일 칸·월 보기에서 같이 쓰는 한 줄짜리 항목 (일정 / 할 일 / 새 일정 입력)
export function AllDayChip({ todo: t, selected, dim, dragging, landClass = '', time, join, run, fold, onSelect, onGrab, onStretch, onToggle, onRename, onCommitDraft, onCancelDraft }: ChipProps) {
  const [editing, setEditing] = useState(false)
  if (t.id === DRAFT_ID) {
    return (
      <div className="cal-chip cal-chip-event cal-chip-draft" style={{ '--ev': eventColor(t) } as CSSProperties}>
        <DraftInput onCommit={onCommitDraft} onCancel={onCancelDraft} />
      </div>
    )
  }
  if (t.id.startsWith(GAP_ID)) return <div className="cal-chip cal-chip-gap" />
  const startEdit = VIEW_ONLY ? undefined : () => setEditing(true)
  const endEdit = () => { refocusChip(); setEditing(false) }
  // 여러 날 일정은 이어진 막대의 첫 칸에서만 Tab 이 멈춘다
  const keyProps = run && run.k > 0 ? {} : {
    tabIndex: 0,
    role: editing ? undefined : 'button',
    'aria-pressed': editing ? undefined : selected,
    onKeyDown: chipKeys(selected, onSelect, startEdit),
  }
  const editor = <DraftInput initial={t.text} onCommit={text => { onRename(text); endEdit() }} onCancel={endEdit} />
  const drag = (dragging ? ' dragging' : '') + (dim && !selected ? ' dim' : '') + landClass
  // 일정, 그리고 시간을 잡은 할 일(일정처럼 본다 — 체크 없이 점)
  if (t.kind === 'event' || time) {
    const count = !time && t.items?.length ? <span className="cal-chip-count">{t.items.length}</span> : null
    return (
      <div
        className={`cal-chip cal-chip-event${time ? ' timed' : ''}${join?.prev ? ' join-prev' : ''}${join?.next ? ' join-next' : ''}${run ? ' run' : ''}${fold ? ' foldable' : ''}${selected ? ' selected' : ''}${drag}`}
        style={{ '--ev': markColor(t) } as CSSProperties}
        data-card={t.id}
        aria-label={editing || !time ? undefined : `${t.text}, ${time}`}
        onPointerDown={onGrab}
        onDoubleClick={startEdit}
        {...(fold ? {} : keyProps)}
      >
        {fold && (
          <button
            className="cal-chip-unfold"
            onPointerDown={e => e.stopPropagation()}
            onDoubleClick={e => e.stopPropagation()}
            onClick={fold.onToggle}
            aria-expanded={fold.open}
            aria-label={fold.open ? L.items.fold : L.items.unfold}
            title={fold.open ? L.items.fold : L.items.unfold}
          ><Icon name={fold.open ? 'down' : 'right'} size={12} /></button>
        )}
        {/* 여러 날 일정은 칸마다 같은 제목을 그 칸만큼 밀어 적는다 — 칸마다 제 몫만 보여, 이어 붙이면 막대 전체에 걸친 한 줄이 된다 */}
        {fold ? <><span className={editing ? 'cal-chip-edit' : 'cal-chip-text'} {...keyProps}>{editing ? editor : t.text}</span>{!editing && count}</> : editing ? editor : run ? <span className="cal-chip-run" style={{ '--k': run.k, '--n': run.n } as CSSProperties}>{t.text}{count}</span> : <>{t.text}{count}</>}
        {t.kind === 'event' && !time && onStretch && !editing && !VIEW_ONLY && <span className="cal-chip-stretch" onPointerDown={onStretch} />}
      </div>
    )
  }
  return (
    <div className={`cal-chip cal-chip-task${t.done ? ' done' : ''}${selected ? ' selected' : ''}${drag}`} data-card={t.id} onPointerDown={onGrab} onDoubleClick={startEdit}>
      <span
        className="cal-chip-check"
        onPointerDown={e => e.stopPropagation()}
        onClick={onToggle}
        title={t.done ? L.cal.markUndone : L.cal.markDone}
        role="checkbox"
        aria-checked={t.done}
        aria-label={t.text}
        aria-disabled={VIEW_ONLY || undefined}
        tabIndex={VIEW_ONLY ? undefined : 0}
        onKeyDown={chipKeys(false, onToggle)}
      />
      {/* 체크가 버튼 안에 들지 않게 글자만 버튼으로 */}
      <span className={editing ? 'cal-chip-edit' : 'cal-chip-text'} {...keyProps}>{editing ? editor : t.text}</span>
    </div>
  )
}
