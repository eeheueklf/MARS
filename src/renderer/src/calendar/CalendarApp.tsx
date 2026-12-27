import { CSSProperties, RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { todayStr, addDays, daysBetween, weekStartStr, formatMinutes, formatShortDate, getCurrentMinutes, parseTime } from '../utils/date'
import { Todo, DEFAULT_EVENT_COLOR, markColor, offFocus } from '../types/todo'
import { type Every, type Scope, expandRepeats, findItem, nearestOccurrence, parseOccurrence } from '../../../shared/repeat'
import { useTodos } from '../hooks/useTodos'
import { isRepeatDay, repeatDays, repeatOf } from '../hooks/todoOps'
import { VIEW_ONLY, useLoadFailed, useSaveFailing } from '../hooks/useRecords'
import { getSettings, useWeekStart } from '../hooks/useSettings'
import { useJournal } from '../hooks/useJournal'
import { useUndo } from '../hooks/useUndo'
import { useRoadmap } from '../hooks/useRoadmap'
import { useWiki } from '../hooks/useWiki'
import { useClaudeUsage } from '../hooks/useClaudeUsage'
import { useActivityProposals, useLiveActivity } from '../hooks/useActivityProposals'
import { isSampleProposal } from '../hooks/sampleProposals'
import { PROPOSAL_ID_PREFIX, nextAfter, sortProposals, stepProposal } from '../types/activity'
import type { ActivityProposal } from '../../../shared/claude'
import { Sidebar, SideJump } from './Sidebar'
import { CalendarToolbar } from './CalendarToolbar'
import { SELECTED_ITEM } from './TimeFields'
import { TopTitle } from './TopTitle'
import { NotePage } from './NotePage'
import { RoadmapPage } from './RoadmapPage'
import { goalsAt, openYear, weekOf } from './roadmap'
import type { GoalLink } from '../components/GoalPop'
import { SettingsPage, type SettingsTab } from './SettingsPage'
import { HoverCard, CardOf } from './HoverCard'
import { ReviewCard } from './ReviewCard'
import { SearchDialog } from './SearchDialog'
import type { Hit } from './search'
import { UndoBar } from './UndoBar'
import { TimeGrid } from './TimeGrid'
import { TwoDayView } from './TwoDayView'
import { MonthView } from './MonthView'
import { YearView } from './YearView'
import { MiniCalendar } from './MiniCalendar'
import { ProposalPanel, WorkPanel } from './ProposalPanel'
import { DAY_MINUTES, DEFAULT_DURATION, Draft, DropTarget, Landed, dayItems, ddays, endTime, mergeWorks, monthCells, shiftMonth, showsIn, twoDayStart, timeSpan } from './model'

type View = { kind: 'days'; count: 2 | 7 } | { kind: 'month' } | { kind: 'year' }

const VIEW_KEY = 'cal-view'
const AGENDA_KEY = 'cal-agenda-open'
const NARROW = 640  // 본문이 이보다 좁으면 2일 보기는 고른 날 한 칸만 (px)

function loadView(): View {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null')
    if (v?.kind === 'month') return { kind: 'month' }
    if (v?.kind === 'year') return { kind: 'year' }
    if (v?.kind === 'days') return { kind: 'days', count: v.count === 7 ? 7 : 2 }  // 예전 일 보기(1)·3일 보기(3)는 2일 보기로
  } catch { /* 저장된 값이 없거나 깨졌으면 기본값 */ }
  return { kind: 'days', count: 7 }
}

// 보기 탭에서의 차례
const viewOrder = (v: View) => v.kind === 'year' ? 3 : v.kind === 'month' ? 2 : v.count === 7 ? 1 : 0

function rangeLabel(days: string[]): string {
  return L.date.rangeTitle(new Date(days[0] + 'T00:00:00'), new Date(days[days.length - 1] + 'T00:00:00'))
}

function useNowMinutes(): number {
  const [now, setNow] = useState(getCurrentMinutes)
  useEffect(() => {
    const id = setInterval(() => setNow(getCurrentMinutes()), 30_000)
    return () => clearInterval(id)
  }, [])
  return now
}

// 본문이 좁은가 — 창 크기를 바꾸면 따라간다
function useNarrow(ref: RefObject<HTMLElement | null>): boolean {
  const [narrow, setNarrow] = useState(false)
  useLayoutEffect(() => {
    const measure = () => setNarrow(ref.current!.clientWidth < NARROW)
    measure()
    const ob = new ResizeObserver(measure)
    ob.observe(ref.current!)
    return () => ob.disconnect()
  }, [])
  return narrow
}

// 보기 이름 — 본문이 좁으면 짧은 이름으로 바꿔 보인다 (CalendarApp.css 의 @container). 줄인 이름에는 마우스를 올리면 전체 이름
const segLabel = (full: string, short: string) => (
  <>
    <span className="cal-seg-full">{full}</span>
    <span className="cal-seg-short" title={full}>{short}</span>
  </>
)

export function CalendarApp() {
  const todoState = useTodos()
  const { allTodos: records, addEvent } = todoState
  // 방금 자리를 잡은 일정 — 만들거나, 옮기거나, 제안을 확정하거나, 되돌렸을 때 그 블록만 잠깐 움직인다 (앱의 주인공 움직임).
  // 곧 비운다 — 날짜를 넘겼다 돌아와 블록이 다시 그려질 때 또 움직이지 않게
  const [landed, setLanded] = useState<Landed>({ ids: [], n: 0 })
  const land = (...ids: string[]) => setLanded(l => ({ ids, n: l.n + 1 }))
  useEffect(() => {
    if (!landed.ids.length) return
    const id = setTimeout(() => setLanded(l => ({ ...l, ids: [] })), 400)
    return () => clearTimeout(id)
  }, [landed])
  const undo = useUndo(land)
  const wiki = useWiki()
  const nowMin = useNowMinutes()
  const today = todayStr()  // useNowMinutes 가 30초마다 다시 그려 주므로 자정이 지나면 갱신된다
  const roadmap = useRoadmap(undo.push)
  const goalMap = roadmap.mapOf(openYear(roadmap.maps, today))
  const goals = goalsAt(goalMap, weekOf(goalMap.start, today))
  // 기준일 — 2일 보기에서는 고른 날 (옆 칸의 일기가 이 날 것)
  const [anchor, setAnchorState] = useState(todayStr)
  // 2일 보기의 첫날 — 고른 날이 보이는 동안은 움직이지 않는다
  const [firstDay, setFirstDay] = useState(() => addDays(todayStr(), -1))
  const first = twoDayStart(firstDay, anchor)
  const setAnchor = (day: string) => {
    setAnchorState(day)
    setFirstDay(twoDayStart(first, day))
  }
  // 사이드바에서 날짜로 가기
  const goDay = (day: string) => {
    closePages()
    setAnchor(day)
  }
  // 그날을 오른쪽 칸(일기 옆)에 놓고 전날과 함께 보인다
  const showDay = (day: string) => {
    setAnchorState(day)
    setFirstDay(addDays(day, -1))
  }
  // 달력에 그릴 목록 — 반복 일정을 보는 해와 그 앞뒤 한 달까지의 회차로 펼친 것
  const year = Number(anchor.slice(0, 4))
  const todos = useMemo(
    () => [...expandRepeats(records, `${year - 1}-12-01`, `${year + 1}-01-31`), ...repeatDays(records, today)],
    [records, year, today]
  )
  // 반복 할 일의 하루 (repeatDays) — 기록에는 없어 체크와 이름만 고친다
  const repeatDay = (id: string) => {
    const at = parseOccurrence(id)
    const t = at && records.find(r => r.id === at.id && r.repeat)
    return t ? { date: at!.date, text: t.text } : null
  }
  const mainRef = useRef<HTMLDivElement>(null)
  const narrow = useNarrow(mainRef)
  const [view, setViewState] = useState<View>(loadView)
  // 본문 자리에 설정을 열었나 — 날짜나 일정으로 가는 동작을 하면 닫혀 달력이 보인다
  const [settings, setSettings] = useState<SettingsTab | null>(null)
  // 연 노트 — 달력 위에 작게 띄운다. 넓게 보면 설정처럼 달력을 잠시 대신하고, 날짜나 일정으로 가면 다시 작아진다
  const [noteId, setNoteId] = useState<string | null>(null)
  const note = noteId ? wiki.nodes.find(n => n.id === noteId) : undefined
  const [wide, setWide] = useState(false)
  const noteWide = !!note && wide
  // 본문 자리에 연 로드맵 — 설정과 같다
  const [roadmapOpen, setRoadmapOpen] = useState(false)
  const openNote = (id: string) => {
    setSettings(null)
    setRoadmapOpen(false)
    if (!note) setWide(false)
    setNoteId(id)
  }
  const widenNote = (on: boolean) => {
    setWide(on)
    if (!on) return
    setSelectedId(null)  // 안 보이는 것을 모르고 지우지 않게
    setDraftState(null)
  }
  const closePages = () => {
    setSettings(null)
    setRoadmapOpen(false)
    setWide(false)
  }
  const toggleRoadmap = () => {
    closePages()
    setNoteId(null)
    setRoadmapOpen(!roadmapOpen)
    setSelectedId(null)
    setDraftState(null)
  }
  const closeRoadmap = () => {
    closePages()
    document.querySelector<HTMLElement>('.cal-roadmap-btn')?.focus()
  }
  const openSettings = (tab: SettingsTab | null) => {
    closePages()
    setNoteId(null)
    setSettings(tab)
    setSelectedId(null)  // 안 보이는 것을 모르고 지우지 않게
    setDraftState(null)
  }
  const closeSettings = () => {
    closePages()
    document.querySelector<HTMLElement>('.cal-settings-btn')?.focus()
  }
  const [draft, setDraftState] = useState<Draft | null>(null)
  // 사이드바의 일정 목록을 접었나
  const [agendaOpen, setAgendaOpen] = useState(() => localStorage.getItem(AGENDA_KEY) !== '0')
  const toggleAgenda = () => {
    setAgendaOpen(!agendaOpen)
    try { localStorage.setItem(AGENDA_KEY, agendaOpen ? '0' : '1') } catch { /* 저장 못 해도 동작엔 지장 없음 */ }
  }
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // 고른 반복 일정을 고치거나 지울 범위 — 다른 것을 고르면 다시 '이 날만'
  const [scoped, setScoped] = useState<{ id: string; scope: Scope } | null>(null)
  const scope: Scope = scoped && scoped.id === selectedId ? scoped.scope : 'one'
  // 바꾸고, 되돌릴 수 있게 알린다 — id 는 바꾸기 전의 것 (되돌리면 그 일정이 다시 자리를 잡는다)
  const undoable = <R,>(id: string, run: () => R, merge?: string): R => {
    let out!: R
    const restore = todoState.track(() => { out = run() })
    if (restore) undo.push({ name: (findItem(records, id) ?? repeatDay(id))?.text ?? '', restore, id, what: 'changed', merge })
    return out
  }
  // 고치거나 지우기 — 반복 일정이면 고른 것은 그 범위만큼, 고르지 않은 것(바로 끌어 옮기기 등)은 그 날만
  const updateTodo = (id: string, patch: Partial<Todo>, merge?: string): string => {
    const run = () => todoState.patchTodo(id, patch, id === selectedId ? scope : 'one')
    // 제목과 체크는 그 자리에서 다시 고치면 되니 알리지 않는다. 지난 날의 반복 할 일은 체크를 풀면 사라지니 알린다
    const day = repeatDay(id)
    const vanishes = 'done' in patch && !!day && day.date < today
    const next = ('text' in patch || 'done' in patch) && !vanishes ? run() : undoable(id, run, merge)
    if (id === selectedId && next !== id) follow(next, scope)
    return next
  }
  const removeTodo = (id: string) => undo.push(todoState.removeTodo(id, id === selectedId ? scope : 'one'))
  // 고친 뒤 id 가 바뀐 일정을 계속 골라 둔다
  const follow = (id: string, s: Scope) => {
    setSelectedId(id)
    setScoped({ id, scope: s })
  }
  // 반복을 막 켠 뒤에는 색이나 시각을 이어 고치기 쉬우니 모두 고치게 해 둔다
  const setEvery = (id: string, every: Every | undefined, days?: number[]) => follow(undoable(id, () => todoState.setEvery(id, every, days)), 'all')
  const setUntil = (id: string, until: string | undefined) => undoable(id, () => todoState.setUntil(id, until), `until:${id}`)
  // Ctrl 을 누르고 끌어 놓으면 복제 — 만든 것을 골라 둔다
  const copyItem = (id: string, patch: Partial<Todo>) => {
    let made: string | null = null
    const restore = todoState.track(() => { made = todoState.copyTodo(id, patch) })
    if (!made || !restore) return
    undo.push({ name: findItem(records, id)?.text ?? '', restore, id, what: 'copied' })
    setSelectedId(made)
    land(made)
    if (isTwoDay && patch.date) setAnchor(patch.date)
  }
  // D-day 는 회차가 아니라 일정에 붙는다 — 이 날만 떼어 내지 않게 늘 모두 고친다
  const setDday = (id: string, on: boolean) => undoable(id, () => todoState.patchTodo(id, { dday: on || undefined }, 'all'))
  // 목표도 회차가 아니라 일정에 붙는다
  const setGoal = (id: string, { goal, amount }: GoalLink) => undoable(id, () => todoState.patchTodo(id, { goal, amount }, 'all'))
  // 도구 막대에서 골라 둔, 다음에 그릴 일정의 색
  const [drawColor, setDrawColor] = useState(DEFAULT_EVENT_COLOR)
  // 색으로 걸러 보기 — 이 색의 일정·블록만 또렷하게, 나머지는 흐리게 (없으면 모두). 켤 때 그리는 색도 맞춰 새로 그린 것이 흐려지지 않게 한다
  const [focusColor, setFocusColor] = useState<string | null>(null)
  const focusOn = (c: string | null) => {
    setFocusColor(c)
    if (c) setDrawColor(c)
  }
  // 그릴 색 고르기 — 걸러 보는 중이면 거르는 색도 따라간다
  const pickDrawColor = (c: string) => {
    setDrawColor(c)
    if (focusColor) setFocusColor(c)
  }
  // 새 일정에 담을 색 — 기본 색이면 '고르지 않음'으로 둔다
  const newColor = drawColor === DEFAULT_EVENT_COLOR ? undefined : drawColor
  // 보기 전용이면 새 일정을 열지 않는다 (빈 칸 클릭·끌기 모두 여기를 거친다). 새 일정은 막대에서 골라 둔 색으로
  const setDraft = (d: Draft | null) => {
    if (VIEW_ONLY && d !== null) return
    setDraftState(d && { ...d, color: newColor })
  }
  const { journals, saveJournal } = useJournal()
  const usage = useClaudeUsage()
  const activity = useActivityProposals(today)
  const proposals = useMemo(
    () => sortProposals(activity.proposals),
    [activity.proposals]
  )
  const live = useLiveActivity()
  const saveFailing = useSaveFailing()
  const loadFailed = useLoadFailed()  // 기록 파일을 못 읽는 중 — 다시 읽힐 때까지 저장되지 않는다

  // 보기 탭의 바탕이 왼쪽으로 가는 중인가 — 늘어나는 쪽이 달라진다
  const [toLeft, setToLeft] = useState(false)
  // 보기를 바꾸면 선택을 푼다 — 월 보기의 '+N개'에 접혀 안 보이는 것을 모르고 지우지 않게
  const setView = (v: View) => {
    if (viewOrder(v) !== viewOrder(view)) setToLeft(viewOrder(v) < viewOrder(view))
    setViewState(v)
    setSelectedId(null)
    try { localStorage.setItem(VIEW_KEY, JSON.stringify(v)) } catch { /* 저장 못 해도 동작엔 지장 없음 */ }
  }

  const [updateState, setUpdateState] = useState<'idle' | 'available' | 'downloaded'>('idle')
  useEffect(() => {
    const offAvailable = window.api.onUpdateAvailable(() => setUpdateState('available'))
    const offDownloaded = window.api.onUpdateDownloaded(() => setUpdateState('downloaded'))
    return () => { offAvailable(); offDownloaded() }
  }, [])

  // 보이는 날짜들 — 주 보기는 그 주 첫날부터 (시작 요일은 설정에 따라), 2일 보기는 first 부터 (좁으면 고른 날만)
  const isTwoDay = view.kind === 'days' && view.count === 2
  const weekStart = useWeekStart()
  const days = useMemo(() => {
    if (view.kind === 'year') return []  // 연 보기는 YearView 가 달마다 직접 그린다
    if (view.kind === 'month') return monthCells(anchor)
    if (isTwoDay && narrow) return [anchor]
    const start = isTwoDay ? first : weekStartStr(anchor)
    return Array.from({ length: view.count }, (_, i) => addDays(start, i))
  }, [anchor, first, narrow, view, weekStart])

  // 주 보기에서는 겹치거나 맞닿는 작업 블록을 합쳐 그린다 (2일 보기는 프로젝트마다 따로). 기록은 그대로다
  const isWeek = view.kind === 'days' && view.count === 7
  const week = useMemo(
    () => isWeek ? mergeWorks(todos, id => todoState.getChildren(id).length > 0, L.main.proposalMore) : null,
    [isWeek, todos]
  )

  const shift = (dir: 1 | -1) => {
    if (view.kind === 'year') return setAnchor(shiftMonth(anchor, dir * 12))
    if (view.kind === 'month') return setAnchor(shiftMonth(anchor, dir))
    const by = dir * days.length  // 보이는 날 수만큼
    setAnchorState(addDays(anchor, by))
    setFirstDay(addDays(first, by))
  }

  const openDay = (date: string) => {
    showDay(date)
    setView({ kind: 'days', count: 2 })
  }

  // 2일 보기에서 날짜를 누르기 — 고른 날을 바꾸고, 다른 날의 상세가 일기 위에 남지 않게 선택을 푼다
  const pickDay = (day: string) => {
    setSelectedId(null)
    setAnchor(day)
  }

  // 시간표에서 고르기 — 2일 보기에서는 고른 것의 날로 옆 칸의 일기도 바꾼다 (보이는 날일 때만 — 칸은 움직이지 않는다)
  const selectItem = (id: string | null) => {
    if (id && repeatDay(id)) return  // 막대에서 고칠 것이 없다
    setSelectedId(id)
    if (!isTwoDay || !id) return
    const date = id.startsWith(PROPOSAL_ID_PREFIX)
      ? proposals.find(p => PROPOSAL_ID_PREFIX + p.id === id)?.date
      : findItem(records, id)?.date
    if (date && days.includes(date)) setAnchor(date)
  }

  // 선택한 항목 (Delete 로 지우기) — 도구 막대에서 고친다 (일정·할 일 모두).
  // 보이는 날의 것만 — 날짜를 넘겨 안 보이게 된 것을 모르고 지우지 않게 (연 보기는 고른 날의 목록에 있는 것)
  const panelItem = selectedId
    ? [findItem(records, selectedId)].find(t => t && showsIn(t, view.kind === 'year' ? [anchor] : days))
    : undefined
  // 제안 상세는 2일 보기에서만 (제안 버튼은 어느 보기든 있다). 고른 날의 제안일 때만 — 아래 일기와 날이 어긋나지 않게
  const selectedProposal = isTwoDay && selectedId?.startsWith(PROPOSAL_ID_PREFIX)
    ? proposals.find(p => PROPOSAL_ID_PREFIX + p.id === selectedId && p.date === anchor)
    : undefined

  // 제안 열기 — 다른 날이나 화면 밖에 있어 안 보이는 제안도 찾아간다.
  // 그 날이 보이는 2일 보기로 옮겨 제안을 선택하고, 블록 시작 시각이 화면 밖이면 스크롤한다 (TimeGrid 의 focus)
  const [gridFocus, setGridFocus] = useState<{ min: number; n: number }>()
  const openProposal = (p: ActivityProposal) => {
    closePages()
    setAnchor(p.date)
    setView({ kind: 'days', count: 2 })
    setSelectedId(PROPOSAL_ID_PREFIX + p.id)
    setGridFocus(f => ({ min: parseTime(p.start), n: (f?.n ?? 0) + 1 }))
  }
  const goProposal = (dir: 1 | -1) => {
    const p = stepProposal(proposals, selectedProposal?.id, dir)
    if (p) openProposal(p)
  }

  // 2일 보기를 떠나면 제안 선택과 옮길 시각을 푼다 — 돌아왔을 때 다시 뜨거나 지난 제안으로 옮기지 않게
  useEffect(() => {
    if (isTwoDay) return
    setSelectedId(id => id?.startsWith(PROPOSAL_ID_PREFIX) ? null : id)
    setGridFocus(undefined)
  }, [isTwoDay])
  const proposalIndex = selectedProposal ? proposals.indexOf(selectedProposal) : -1

  // 빠른 검색에서 고른 것으로 간다 — 날짜가 있으면 그날의 2일 보기에서 고르고, 없으면 사이드바에서 보여 준다
  const [searchOpen, setSearchOpen] = useState(false)
  const [jump, setJump] = useState<SideJump | null>(null)
  const openHit = (hit: Hit) => {
    setSearchOpen(false)
    if (hit.kind === 'note') openNote(hit.id)
    if (hit.kind === 'memo' || hit.kind === 'note') return setJump({ kind: hit.kind, id: hit.id })
    // 지운 반복 할 일은 마지막으로 한 날로
    if (hit.date && repeatDay(hit.id)) {
      closePages()
      return openDay(hit.date)
    }
    // 하위 할 일은 달력에 없으니 부모로
    const found = findItem(records, hit.id)
    const t = records.find(p => p.id === found?.parentId) ?? found
    // 오늘 차례가 아닌 반복 할 일은 할 일 목록에 없다
    if (t?.repeat && !isRepeatDay(repeatOf(t)!, today)) return openSettings('repeats')
    if (hit.kind === 'todo' && !(t?.date && !t.repeat)) return setJump({ kind: 'todo', id: hit.id })
    if (t) return showItem(t)
    closePages()
    openDay(hit.date!)
  }

  // 달력에 있는 일정으로 가기 — 그날의 2일 보기에서 고르고, 시각이 화면 밖이면 스크롤한다
  const showItem = (t: Todo) => {
    closePages()
    setDraftState(null)
    openDay(t.date!)
    setFocusColor(null)  // 걸러 보는 중이면 찾은 것이 흐릴 수 있다
    setSelectedId(t.id)
    if (t.start) setGridFocus(f => ({ min: parseTime(t.start!), n: (f?.n ?? 0) + 1 }))
  }

  // Windows 알림에서 온 것 — 듣는 것은 한 번만 달고, 하는 일은 지금 화면의 것으로
  const fromNotice = useRef({ item: (_: string) => {}, proposal: (_: ActivityProposal) => {}, accept: (_: ActivityProposal) => {} })
  fromNotice.current = {
    item: id => {
      setSearchOpen(false)
      const found = findItem(records, id)
      // 알림이 뜬 뒤에 반복을 켰으면 가까운 회차로
      const t = found && (!parseOccurrence(id) ? nearestOccurrence(found, today) : found)
      if (t?.date) showItem(t)
    },
    // 앱에서 이미 확정·무시했으면 그날만 보인다
    proposal: p => { setSearchOpen(false); openProposal(p) },
    accept: p => {
      const id = todoState.addDoneBlock({ text: p.name, date: p.date, start: p.start, end: p.end, work: p.parts })
      activity.resolve(p.id, 'accepted')
      if (selectedId === PROPOSAL_ID_PREFIX + p.id) setSelectedId(id)
    },
  }
  useEffect(() => {
    const offs = [
      window.api.onOpenItem(id => fromNotice.current.item(id)),
      window.api.onOpenProposal(p => fromNotice.current.proposal(p)),
      window.api.onAcceptProposal(p => fromNotice.current.accept(p)),
    ]
    return () => offs.forEach(off => off())
  }, [])

  // 확정·무시한 뒤에는 바로 다음 제안을 연다 (이름 보고 Enter 를 이어 가며 차례로 처리하게). 남은 게 없으면 false
  const advance = (ids: string[]) => {
    const next = nextAfter(proposals, ids)
    if (next) openProposal(next)
    return !!next
  }

  // 제안 확정 — 완료한 시간 블록으로 남긴다 (색은 고르지 않은 시간 블록의 색 — 팔레트의 첫 색). 마지막 제안이었으면 그 블록을 선택해 둔다 (시간을 고치려면 바로 고칠 수 있게)
  const acceptProposal = (p: ActivityProposal, name: string) => {
    // 개발 모드의 예시는 기록에 남기지 않는다
    const id = isSampleProposal(p.id) ? null
      : todoState.addDoneBlock({ text: name, date: p.date, start: p.start, end: p.end, work: p.parts })
    activity.resolve(p.id, 'accepted')
    if (id) land(id)
    if (!advance([p.id])) setSelectedId(id)
  }
  // 키보드(Delete)로 무시할 때는 다음 제안으로 가지 않는다 — 길게 누르면 줄줄이 무시되므로 (무시는 되돌릴 수 없다)
  const dismissProposal = (p: ActivityProposal, next = true) => {
    activity.resolve(p.id, 'dismissed')
    if (!next || !advance([p.id])) setSelectedId(null)
  }
  // 그 날의 제안 모두 무시
  const dismissDay = (date: string) => {
    const ids = proposals.filter(p => p.date === date).map(p => p.id)
    ids.forEach(id => activity.resolve(id, 'dismissed'))
    if (!advance(ids)) setSelectedId(null)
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
    land(id)
    if (isTwoDay) setAnchor(draft.date)
  }

  // ── 키보드 — Ctrl+K 로 검색, Esc 로 선택 풀기 (선택한 것이 없으면 노트 닫기, 노트도 없으면 걸러 보기 끄기), Delete 로 선택한 것 지우기, Ctrl+Z 로 방금 지우거나 바꾼 것 되돌리기,
  // 고른 블록에서 Tab 이면 막대의 시각 칸으로 (돌아올 때는 그 칸에서 Esc) ──
  const keyRef = useRef((_: KeyboardEvent) => {})
  keyRef.current = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyK') {
      setSearchOpen(true)
      e.preventDefault()
      return
    }
    if (searchOpen) return  // 검색 창의 키는 그 창이 받는다
    // 글자(e.key)가 아니라 자리(e.code)로 본다 — 한글 자판에서는 Z 가 'ㅋ' 으로 온다.
    // 글을 쓰는 칸에서는 그 칸의 되돌리기를 쓰게 둔다 (체크박스는 글 칸이 아니다)
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.code === 'KeyZ' && undo.last
      && !target.closest('input:not([type="checkbox"]), textarea, [contenteditable="true"]')) {
      undo.undo()
      e.preventDefault()
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if ((settings || roadmapOpen || noteWide) && e.key === 'Escape' && !target.closest('input:not([type="checkbox"]), textarea, [contenteditable="true"]')) {
      settings ? closeSettings() : roadmapOpen ? closeRoadmap() : setNoteId(null)
      e.preventDefault()
      return
    }
    if (target.closest('input, textarea, [contenteditable="true"]')) return
    const k = e.key.toLowerCase()
    if (k === 'tab') {
      const field = !e.shiftKey && target.matches(SELECTED_ITEM) && mainRef.current!.querySelector<HTMLElement>('.cal-bar-time')
      if (!field) return
      field.focus()
      e.preventDefault()
      return
    }
    if (k === 'escape') selectedId ? setSelectedId(null) : note ? setNoteId(null) : setFocusColor(null)
    else if ((k === 'delete' || k === 'backspace') && panelItem && !VIEW_ONLY) {
      removeTodo(panelItem.id)
      setSelectedId(null)
    } else if ((k === 'delete' || k === 'backspace') && selectedProposal) {
      dismissProposal(selectedProposal, false)
    } else return
    e.preventDefault()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keyRef.current(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // 사이드바: 기준일의 일정
  const agenda = useMemo(() => dayItems(todos, anchor, true), [todos, anchor])
  const dayProposals = proposals.filter(p => p.date === anchor)
  const countdown = useMemo(() => ddays(records, today), [records, today])

  // 미니 달력의 점 — 일기를 쓴 날
  const markedDates = useMemo(
    () => new Set(journals.filter(j => j.content.trim()).map(j => j.date)),
    [journals]
  )


  const liveText = live && `${L.cal.working} · ${live.project} · ${L.date.duration(Math.max(0, Math.round((Date.now() - live.startMs) / 60_000)))}`

  const viewName = view.kind !== 'days' ? view.kind : view.count === 7 ? 'week' : 'two'
  const title = view.kind === 'year'
    ? L.date.yearTitle(Number(anchor.slice(0, 4)))
    : view.kind === 'month'
    ? L.date.monthTitle(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)))
    : rangeLabel(days)
  // 자리가 모자랄 때의 제목 — 연도를 뺀 달만 (연 보기는 이미 짧다)
  const shortTitle = view.kind === 'year' ? title
    : view.kind === 'month' ? L.date.monthShort(Number(anchor.slice(5, 7)))
    : L.date.rangeShort(Number(days[0].slice(5, 7)), Number(days[days.length - 1].slice(5, 7)))
  // 끌어서 다른 날로 — 일정은 여러 날 길이를 유지, 할 일은 하위 항목과 함께
  const moveDays = (t: Todo, delta: number, copy: boolean) => {
    if (copy) return copyItem(t.id, { date: addDays(t.date!, delta), endDate: t.endDate && addDays(t.endDate, delta) })
    if (t.kind === 'event') {
      land(updateTodo(t.id, { date: addDays(t.date!, delta), endDate: t.endDate ? addDays(t.endDate, delta) : undefined }))
    } else {
      land(t.id)
      undoable(t.id, () => todoState.moveToDate(t.id, addDays(t.date!, delta)))
    }
  }

  // 블록을 끌어 옮기면 날짜까지 온다 — 끝만 늘리거나 제목을 고친 것은 자리를 옮긴 것이 아니다
  const updateItem = (id: string, patch: Partial<Todo>) => {
    const next = updateTodo(id, patch)
    if (patch.date) land(next)
  }

  // 막대에서 고친 것 — 날짜를 바꿔 화면 밖으로 나가면 따라간다
  const changeItem = (patch: Partial<Todo>) => {
    if (!panelItem) return
    const next = updateTodo(panelItem.id, patch, `bar:${panelItem.id}`)
    if (!patch.date) return
    land(next)
    if (!showsIn({ ...panelItem, ...patch }, days)) setAnchor(patch.date)
  }

  // 마우스를 올린 블록의 요약 카드에 적을 것
  const cardOf: CardOf = id => {
    const p = proposals.find(p => PROPOSAL_ID_PREFIX + p.id === id)
    if (p) return { proposal: true, estimated: p.estimated, todo: { id, text: p.name, done: false, date: p.date, start: p.start, end: p.end, work: p.parts } }
    const works = week?.todos.find(t => t.id === id && week.groups.has(id))
    if (works) return { proposal: false, todo: works }
    const todo = findItem(records, id) ?? todos.find(t => t.id === id)
    return todo && { proposal: false, todo, children: todoState.getChildren(todo.id) }
  }

  // 종일 일정 칩의 오른쪽 끝을 끌어 끝 날짜를 바꾼다 — 시작일까지 줄이면 하루짜리
  const stretchEvent = (t: Todo, end: string) => updateTodo(t.id, { endDate: end > t.date! ? end : undefined })

  // 할 일 목록에서 끌어다 놓기 — 시간표면 그 시각(길이는 원래대로, 없으면 1시간), 종일 줄이면 시간 빼기,
  // 월 칸이면 날짜만 (그날의 할 일이 된다 — 오늘 칸은 MonthView 가 받지 않는다).
  const dropTodo = (id: string, target: DropTarget) => {
    const t = findItem(records, id)
    // 반복·하위 할 일은 날짜 개념이 달라서 옮기지 않는다
    if (!t || t.repeat || t.parentId) return
    const patch: Partial<Todo> = { date: target.date }
    if (target.start === null) {
      patch.start = undefined
      patch.end = undefined
    } else if (target.start != null) {
      const span = t.start && t.end && parseTime(t.end) !== parseTime(t.start) ? timeSpan({ start: t.start, end: t.end }) : null
      const dur = span ? span.end - span.start : DEFAULT_DURATION
      // 하루 안에 들어가게 당겨 놓는다 — 원래 자정을 넘기던 것은 놓은 시각 그대로 (다시 자정을 넘긴다)
      const start = span && span.end > DAY_MINUTES ? target.start : Math.min(target.start, DAY_MINUTES - dur)
      patch.start = formatMinutes(start)
      patch.end = endTime(start + dur)
      patch.endDate = undefined  // 시간 일정은 하루짜리
    }
    if (t.kind === 'event' && t.endDate && target.start === undefined) {
      patch.endDate = addDays(target.date, daysBetween(t.date!, t.endDate))
    }
    land(updateTodo(id, patch))
  }

  // 지금 작업 중 — 오늘 시작한 것이면 시간표의 오늘 칸에 시작부터 지금까지를 띠로 그린다
  const liveStart = live?.date === today ? parseTime(live.start) : undefined

  const viewProps = {
    days, todos, today, selectedId, focusColor, draft, usage, liveStart, landed,
    onSelect: selectItem, onDraft: setDraft, onCommitDraft: commitDraft, onUpdate: updateItem, onOpenDay: openDay,
    onMoveDays: moveDays,
    onCopy: copyItem,
    onStretch: stretchEvent,
    onDropTodo: dropTodo,
  }
  // 시간표에만 — 끌어서 그리는 새 일정의 색, 시간을 잡은 할 일 블록에 적는 하위 할 일
  const gridProps = { ...viewProps, newColor, childrenOf: todoState.getChildren, onToggleTodo: todoState.toggleTodo }

  return (
    <div className={`cal${VIEW_ONLY ? ' view-only' : ''}`}>
      <aside className="cal-side">
        <MiniCalendar
          anchor={anchor}
          today={today}
          todos={records}
          markedDates={markedDates}
          onPick={goDay}
        />
        {loadFailed && <div className="update-banner warn" role="alert">{L.cal.loadFailed}</div>}
        {saveFailing && <div className="update-banner warn" role="alert">{L.cal.saveFailed}</div>}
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
        {countdown.length > 0 && (
          <div className="cal-dday" role="group" aria-label={L.dday.title}>
            {countdown.map(({ todo, left }) => (
              <button
                key={todo.id}
                className={`cal-agenda-item${todo.id === selectedId ? ' selected' : offFocus(todo, focusColor) ? ' dim' : ''}`}
                style={{ '--ev': markColor(todo) } as CSSProperties}
                title={formatShortDate(todo.date!)}
                onClick={() => { goDay(todo.date!); setSelectedId(todo.id) }}
              >
                <span className="cal-agenda-dot" />
                <span className="cal-agenda-text">{todo.text}</span>
                <span className={`cal-dday-left${left === 0 ? ' now' : ''}`}>{L.dday.left(left)}</span>
              </button>
            ))}
          </div>
        )}
        <Sidebar
          todos={todoState}
          wiki={wiki}
          openNoteId={note?.id ?? null}
          onOpenNote={openNote}
          onMoveToToday={ids => undoable(ids[0], () => ids.forEach(id => todoState.moveToDate(id, today)))}
          day={anchor}
          agenda={
            <div className="cal-agenda">
              <button className="cal-agenda-title" onClick={toggleAgenda} aria-expanded={agendaOpen}>
                {anchor === today ? L.common.today : formatShortDate(anchor)}
                {!agendaOpen && agenda.length > 0 && <span className="cal-agenda-count">{agenda.length}</span>}
                <Icon name={agendaOpen ? 'down' : 'right'} size={12} />
              </button>
              {agendaOpen && <div className="cal-agenda-list">
              {anchor !== today && agenda.length === 0 && dayProposals.length === 0 && (
                <div className="cal-agenda-empty">
                  {L.cal.noEvents}
                  {/* 연 보기에는 일정을 만들 빈 칸이 없다 */}
                  {view.kind !== 'year' && <div className="empty-hint">{L.cal.noEventsHint}</div>}
                </div>
              )}
              {agenda.map(({ todo, time }) => (
                <button
                  key={todo.id}
                  className={`cal-agenda-item${todo.id === selectedId ? ' selected' : offFocus(todo, focusColor) ? ' dim' : ''}`}
                  style={{ '--ev': markColor(todo) } as CSSProperties}
                  onClick={() => { closePages(); setSelectedId(todo.id) }}
                >
                  <span className="cal-agenda-dot" />
                  <span className="cal-agenda-text">{todo.text}</span>
                  <span className="cal-agenda-time">{time ?? L.common.allDay}</span>
                </button>
              ))}
              {dayProposals.length > 0 && (
                <button className="cal-agenda-item cal-agenda-proposals" onClick={() => openProposal(dayProposals[0])}>
                  {L.cal.dayProposals(dayProposals.length)}
                </button>
              )}
              </div>}
            </div>
          }
          goals={goals}
          onGoal={setGoal}
          onRule={(id, rule) => undoable(id, () => todoState.setRule(id, rule))}
          onDeleted={undo.push}
          jump={jump}
          onSearch={() => setSearchOpen(true)}
          roadmapOpen={roadmapOpen}
          onRoadmap={toggleRoadmap}
          onAllRepeats={() => openSettings('repeats')}
          settingsOpen={!!settings}
          onSettings={() => openSettings(settings ? null : 'main')}
        />
      </aside>

      <div className="cal-main" ref={mainRef}>
        {/* 로드맵에서는 지운 것만 알린다 — 옮기고 고친 것은 알림 없이 Ctrl+Z 로 */}
        <UndoBar name={roadmapOpen && undo.last?.what ? undefined : undo.last?.name} what={undo.last?.what} count={roadmapOpen ? 1 : undo.count} onUndo={undo.undo} onHold={undo.hold} />

        {settings ? (
          <SettingsPage
            tab={settings}
            records={records}
            today={today}
            onTab={setSettings}
            onClose={closeSettings}
            onSave={(id, patch) => undoable(id, () => todoState.patchTodo(id, patch))}
            onRemove={removeTodo}
            onOpenEvent={showItem}
          />
        ) : roadmapOpen ? (
          <RoadmapPage roadmap={roadmap} todos={todoState} today={today} onClose={closeRoadmap} />
        ) : !noteWide && <>
          <header className="cal-top">
            <TopTitle full={title} short={shortTitle} />
            {window.api.viewFolder && <span className="cal-view-only" title={window.api.viewFolder}>{L.cal.viewOnly}</span>}
            {liveText && (
              // 좁으면 글이 줄어 점만 남는다 — 마우스를 올리면 전체 문구
              <span className="cal-live-chip" title={`${liveText}
${L.cal.liveTitle(live!.start)}`}>
                <span className="cal-live-dot" />
                <span className="cal-live-text">{liveText}</span>
              </span>
            )}
            <div className="cal-nav">
              <div className={`cal-seg${toLeft ? ' to-left' : ''}`} role="tablist">
                <button className={viewName === 'two' ? 'active' : ''} onClick={() => setView({ kind: 'days', count: 2 })} aria-label={L.cal.viewTwo}>{segLabel(L.cal.viewTwo, L.cal.viewShort.two)}</button>
                <button className={viewName === 'week' ? 'active' : ''} onClick={() => setView({ kind: 'days', count: 7 })} aria-label={L.cal.viewWeek}>{segLabel(L.cal.viewWeek, L.cal.viewShort.week)}</button>
                <button className={viewName === 'month' ? 'active' : ''} onClick={() => setView({ kind: 'month' })} aria-label={L.cal.viewMonth}>{segLabel(L.cal.viewMonth, L.cal.viewShort.month)}</button>
                <button className={viewName === 'year' ? 'active' : ''} onClick={() => setView({ kind: 'year' })} aria-label={L.cal.viewYear}>{segLabel(L.cal.viewYear, L.cal.viewShort.year)}</button>
              </div>
              {activity.enabled && !window.api.viewFolder && (
                <>
                  <button
                    className="cal-icon-btn"
                    onClick={activity.refresh}
                    disabled={activity.loading}
                    title={activity.loading ? L.cal.proposalsLoading : L.cal.refreshTitle(getSettings().activityDays)}
                  ><Icon name="refresh" /></button>
                  {proposals.length > 0 && (
                    <button className="cal-btn" onClick={() => openProposal(proposals[0])} title={L.cal.openProposals} aria-label={`${L.cal.proposals} ${proposals.length}`}>
                      {/* 좁은 창에서는 글자를 숨기고 숫자만 (설명은 title) */}
                      <span className="cal-btn-label">{L.cal.proposals} </span>{proposals.length}
                    </button>
                  )}
                </>
              )}
              <ReviewCard records={records} day={anchor} today={today} nowMin={nowMin} span={viewName === 'two' ? 'day' : viewName} />
              <button className="cal-btn" onClick={() => showDay(today)}>{L.common.today}</button>
              <button className="cal-icon-btn" onClick={() => shift(-1)} title={L.cal.prev} aria-label={L.cal.prev}><Icon name="left" /></button>
              <button className="cal-icon-btn" onClick={() => shift(1)} title={L.cal.next} aria-label={L.cal.next}><Icon name="right" /></button>
            </div>
          </header>

          {/* 보기 전용이면 고칠 것이 없으니 막대에 색 줄만 둔다 (색으로 걸러 보기) */}
          <CalendarToolbar
            item={panelItem}
            drawColor={drawColor}
            focusColor={focusColor}
            onDrawColor={pickDrawColor}
            onFocusColor={focusOn}
            viewOnly={VIEW_ONLY}
            onChange={changeItem}
            onDday={on => panelItem && setDday(panelItem.id, on)}
            onEvery={(every, days) => panelItem && setEvery(panelItem.id, every, days)}
            onUntil={until => panelItem && setUntil(panelItem.id, until)}
            scope={scope}
            onScope={s => panelItem && setScoped({ id: panelItem.id, scope: s })}
            goals={goals}
            onGoal={link => panelItem && setGoal(panelItem.id, link)}
            onDelete={() => { if (panelItem) { removeTodo(panelItem.id); setSelectedId(null) } }}
          />

          <div className="cal-sheet">
            {view.kind === 'year'
              ? <YearView
                  anchor={anchor} todos={todos} today={today} journals={journals} usage={usage} selectedId={selectedId}
                  focusColor={focusColor} onFocusColor={focusOn}
                  onPick={setAnchor} onOpenDay={openDay} onSelect={selectItem}
                />
              : view.kind === 'month'
              ? <MonthView {...viewProps} month={anchor.slice(0, 7)} />
              : isTwoDay
                ? <TwoDayView
                    {...gridProps} proposals={proposals} nowMin={nowMin} pickedDay={anchor} onOpenDay={pickDay} journals={journals} onSaveJournal={saveJournal}
                    focus={gridFocus}
                    aside={selectedProposal ? (
                      <ProposalPanel
                        proposal={selectedProposal}
                        index={proposalIndex}
                        count={proposals.length}
                        onStep={goProposal}
                        onAccept={name => acceptProposal(selectedProposal, name)}
                        onDismiss={() => dismissProposal(selectedProposal)}
                        dayCount={proposals.filter(p => p.date === selectedProposal.date).length}
                        onDismissDay={() => dismissDay(selectedProposal.date)}
                        onClose={() => setSelectedId(null)}
                      />
                    ) : panelItem?.work && days.includes(panelItem.date!) && (
                      <WorkPanel key={panelItem.id} title={panelItem.text} work={panelItem.work} onRename={text => changeItem({ text })} onClose={() => setSelectedId(null)} />
                    )}
                  />
                : <TimeGrid {...gridProps} todos={week!.todos} works={week!.groups} nowMin={nowMin} />}
          </div>
        </>}
        {note && (
          <NotePage
            key={note.id}
            node={note}
            folder={wiki.nodes.find(n => n.id === note.parentId)?.title}
            wide={noteWide}
            onWide={widenNote}
            onSave={content => wiki.updateContent(note.id, content)}
            onClose={() => setNoteId(null)}
          />
        )}
      </div>
      <HoverCard cardOf={cardOf} />
      {searchOpen && <SearchDialog todos={records} journals={journals} today={today} onPick={openHit} onClose={() => setSearchOpen(false)} />}
    </div>
  )
}

