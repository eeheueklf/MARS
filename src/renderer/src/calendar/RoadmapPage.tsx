import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { AREAS, type Area, type BoardItem, type Goal, type Roadmap } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import type { useTodos } from '../hooks/useTodos'
import type { Deleted } from '../hooks/useUndo'
import { VIEW_ONLY } from '../hooks/useRecords'
import { type BoardHandle, RoadmapBoard } from './RoadmapBoard'
import { RoadmapMenu } from './RoadmapMenu'
import { RoadmapPanel } from './RoadmapPanel'
import { GoalNote } from './GoalNote'
import { GoalOrb } from './GoalOrb'
import { WeekCheck } from './WeekCheck'
import { LightForm } from './LightForm'
import { CarryOver, NextYear } from './YearTurn'
import { areaVars } from './StairBars'
import { boardOf, freeSpot, topZ } from './board'
import { previewPhoto, storeBundled } from './BoardPhoto'
import { preparePhotos } from './photoWork'
import { EXAMPLE_NOTES, EXAMPLE_PHOTOS, EXAMPLE_STICKERS } from './exampleBoard'
import { type Slot, goalSpan, reviewSpan, slotOf } from './goalEvents'
import { WEEKS, carried, checkWeek, exampleGoals, firstDay, goalAt, goalsAt, isLight, nextStart, openYear, shareOf, startFrom, weekOf } from './roadmap'

type Screen = { kind: 'board' } | { kind: 'example'; goals: Goal[]; items: BoardItem[] } | { kind: 'check' } | { kind: 'light' }
const BOARD: Screen = { kind: 'board' }
const STICKER = { w: 230, size: 18 }
const paperOf = (area: Area) => 1 + AREAS.indexOf(area)

interface Props {
  roadmap: RoadmapState
  todos: ReturnType<typeof useTodos>
  today: string
  onChanged: (change: Deleted) => void  // 되돌릴 수 있게 알린다
  onClose: () => void
}

// 본문 자리에 여는 로드맵 — 설정·노트처럼 달력을 잠시 대신한다.
// 위는 사진과 글을 붙이는 판, 아래는 52주의 계단. 목표는 판의 입체 아이콘 옆에 붙는 쪽지에 적고, 주간 점검·가볍게 하기는 그 자리를 대신해 열린다
export function RoadmapPage({ roadmap, todos, today, onChanged, onClose }: Props) {
  const { maps } = roadmap
  const [picked, setPicked] = useState<number | null>(null)
  const current = openYear(maps, today)
  const year = picked ?? current
  const own = roadmap.mapOf(year)
  const [screen, setScreen] = useState<Screen>(BOARD)
  // 예시를 보는 동안에는 저장하지 않은 예시가 내 목표를 대신한다
  const example = screen.kind === 'example' ? screen : undefined
  const map: Roadmap = example ? { ...own, goals: example.goals } : own
  const before = roadmap.mapOf(year - 1)
  const week = Math.min(WEEKS, Math.max(1, weekOf(map.start, today)))
  const goals = goalsAt(map, week)

  const turning = !map.goals.length && before.goals.length > 0
  const past = !map.goals.length && !turning && year < current
  const [writing, setWriting] = useState<{ area: Area; from?: string } | null>(null)  // 쪽지에 적고 있는 목표
  const shown = example?.items ?? boardOf(roadmap.items, String(year), !!writing || (!turning && !past), goals)
  const years = [current, ...maps.filter(m => m.goals.length).map(m => Number(m.id)), ...roadmap.items.map(t => Number(t.year))]
  const canNext = year < Math.max(...years) || map.goals.length > 0

  const [hits, setHits] = useState<Partial<Record<Area, number>>>({})
  const hit = (area: Area) => setHits(h => ({ ...h, [area]: (h[area] ?? 0) + 1 }))

  const closeRef = useRef<HTMLButtonElement>(null)
  const boardRef = useRef<BoardHandle>(null)
  // 키보드로 열어도 바로 로드맵에서 이어 가게
  useEffect(() => closeRef.current?.focus(), [])
  // 안쪽 화면에서 Esc 는 판으로 돌아간다 (판에서는 CalendarApp 이 로드맵을 닫는다)
  useEffect(() => {
    if (screen.kind === 'board') return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      setScreen(BOARD)
      e.stopPropagation()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [screen.kind])

  // 사진을 놓지 못한 까닭 — 잠깐 보였다 사라진다
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(id)
  }, [notice])
  const [dropping, setDropping] = useState(false)
  useEffect(() => {
    if (VIEW_ONLY) return
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea') || !e.clipboardData?.files.length || !boardRef.current) return
      e.preventDefault()
      boardRef.current.addPhotos(e.clipboardData.files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [])

  const goYear = (to: number) => {
    setPicked(to)
    setWriting(null)
    setScreen(BOARD)
  }
  // 새 목표의 이름은 종이 스티커로 판에 붙는다
  const stickers = (named: Goal[], all: BoardItem[]) => named.reduce<BoardItem[]>((made, g) => {
    const items = [...all, ...made]
    return [...made, {
      id: crypto.randomUUID(), year: String(year), ...freeSpot(items, STICKER.w, STICKER.size * 2), ...STICKER,
      turn: made.length % 2 ? 2 : -3, z: topZ(items) + 1, text: g.name, paper: paperOf(g.area),
    }]
  }, [])
  const saveGoal = (goal: Goal, slot: Slot | null) => {
    const old = map.goals.find(g => g.id === goal.id)
    const restore = todos.placeEvents(old ? goalSpan(old, map.start) : null, goalSpan(goal, map.start), slot)
    if (!old) {
      roadmap.saveGoal(year, goal)
      roadmap.addItems(goal.name, stickers([goal], boardOf(roadmap.items, String(year), true)), restore)
    } else roadmap.changeGoal(year, goal, restore)
    setWriting(null)
  }
  const review = reviewSpan(map.start, L.roadmap.checkTitle)
  const saveReview = (slot: Slot | null) => {
    const restore = todos.placeEvents(review, review, slot)
    if (restore) onChanged({ name: review.text, what: 'changed', restore })
  }
  const reviewSlot = slotOf(todos.allTodos, review, today)
  // 달력에 넣어 둔 일정도 새 기간에 맞춘다
  const changeStart = (day: string) => {
    const next = startFrom(day)
    const spans = [...map.goals.map(g => [goalSpan(g, map.start), goalSpan(g, next.start)]), [review, reviewSpan(next.start, review.text)]]
    const restores = spans.map(([old, now]) => {
      const slot = slotOf(todos.allTodos, old, today)
      return slot && todos.placeEvents(old, now, slot)
    })
    roadmap.changeStart(year, next, () => restores.reverse().forEach(restore => restore?.()))
  }
  const startYear = (keep: Goal[], fresh: Area[]) => {
    const next = keep.map(g => carried(g, before.start, crypto.randomUUID()))
    // 지난 로드맵이 이 해로 넘어왔으면 그것이 끝난 다음 날부터 센다
    const after = firstDay(before.start, WEEKS + 1)
    const start = after.startsWith(`${year}-`) && after > `${year}-01-07` && !map.picked ? startFrom(after) : {}
    roadmap.update(year, m => ({ ...m, ...start, goals: next }))
    if (next.length) roadmap.addItems(next[0].name, stickers(next, boardOf(roadmap.items, String(year), true)))
    if (fresh.length) setWriting({ area: fresh[0] })
  }

  const canClear = !VIEW_ONLY && !example && (own.goals.length > 0 || !!own.picked || !!own.notes?.length || !!own.light?.length || !!own.carry?.length || roadmap.items.some(t => t.year === String(year)))
  const clearYear = () => {
    if (!window.confirm(L.roadmap.clearConfirm(year))) return
    setPicked(year)  // 비우면 처음 여는 해가 바뀔 수 있다 — 보던 해에 머문다
    setWriting(null)
    roadmap.clearYear(year)
  }

  const canTry = !VIEW_ONLY && screen.kind === 'board' && !writing && !turning && !past && !own.goals.length && !roadmap.items.some(t => t.year === String(year) && !t.area)
  const tryExample = () => {
    const { names, saving, notes } = L.roadmap.example
    const made = exampleGoals(names, saving, L.roadmap.defaultUnit, own.start, week)
    const top = topZ(shown)
    const added: Omit<BoardItem, 'id' | 'year' | 'z'>[] = [
      ...EXAMPLE_PHOTOS.map(({ src, ...spot }) => ({ ...spot, photo: previewPhoto(src), ratio: 1 })),
      ...made.map(g => ({ ...STICKER, ...EXAMPLE_STICKERS[g.area], text: g.name, paper: paperOf(g.area) })),
      { ...EXAMPLE_NOTES.hand, text: notes.hand },
      { ...EXAMPLE_NOTES.paper, text: notes.paper },
    ]
    setScreen({ kind: 'example', goals: made, items: [...shown, ...added.map((t, i) => ({ ...t, id: crypto.randomUUID(), year: String(year), z: top + 1 + i }))] })
  }
  const exampleJob = useRef<symbol>()
  useLayoutEffect(() => () => { exampleJob.current = undefined }, [year, example])
  const startExample = async ({ goals: made, items }: { goals: Goal[]; items: BoardItem[] }) => {
    if (exampleJob.current) return
    const job = exampleJob.current = Symbol()
    const active = () => job === exampleJob.current
    const urls = items.flatMap(t => t.photo ?? [])
    const photos = await preparePhotos(urls, storeBundled, active)
    if (!photos || !active()) return
    exampleJob.current = undefined
    if (photos.length !== urls.length) return setNotice(L.roadmap.photoFailed)
    let i = 0
    const placed = items.filter(t => !t.area).map(t => {
      if (!t.photo) return t
      const { photo, ratio } = photos[i++]
      return { ...t, photo, ratio }
    })
    if (!roadmap.addPhotos(made[0].name, placed, photos)) return setNotice(L.roadmap.photoFailed)
    roadmap.update(year, m => ({ ...m, goals: made }))
    setScreen(BOARD)
  }

  const subtitle = past ? L.roadmap.goodThings : turning ? L.roadmap.turnPick : isLight(map, week) ? `${L.roadmap.weekName(week)}, ${L.roadmap.lightWeek}` : L.roadmap.weekName(week)

  // 하던 목표가 끝나는 때가 있으면 그다음 목표를 적는다
  const newGoal = (area: Area) => {
    const goals = map.goals.filter(g => g.area === area)
    setWriting({ area, from: goals.length ? nextStart(goals, map.start) : undefined })
  }

  return (
    <>
      <header className="cal-top rm-top">
        <div className="cal-nav">
          {!VIEW_ONLY && (
            <RoadmapMenu
              onBoard={screen.kind === 'board' || !!example} canAdd={!example} canGoal={!example && !turning && !past}
              back={() => setScreen(BOARD)}
              onGoal={newGoal}
              onPhoto={() => { flushSync(() => setScreen(BOARD)); boardRef.current!.pickPhoto() }}
              onText={kind => boardRef.current!.write(kind)}
            />
          )}
          <button ref={closeRef} className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
        </div>
      </header>

      <div className="cal-sheet rm-sheet">
        <div
          key={screen.kind}
          className={`rm-scroll${dropping ? ' dropping' : ''}`}
          onDragOver={e => { if (!VIEW_ONLY && screen.kind === 'board' && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true) } }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false) }}
          onDrop={e => {
            setDropping(false)
            if (VIEW_ONLY || !e.dataTransfer.files.length || !boardRef.current) return
            e.preventDefault()
            boardRef.current.addPhotos(e.dataTransfer.files, e)
          }}
        >
          {screen.kind === 'check' ? (
            <WeekCheck year={year} map={map} roadmap={roadmap} today={today} week={week} first={reviewSlot ? checkWeek(map.start, week, today, reviewSlot.days[0]) : week} onLight={() => setScreen({ kind: 'light' })} onDone={() => setScreen(BOARD)} />
          ) : screen.kind === 'light' ? (
            <LightForm year={year} map={map} roadmap={roadmap} week={week} onClose={() => setScreen(BOARD)} />
          ) : (
            <div className="rm-page" {...(example ? { inert: '' } : {})}>
              <RoadmapBoard
                ref={example ? undefined : boardRef}
                key={`board:${year}`}
                year={String(year)}
                items={shown}
                roadmap={roadmap}
                areaName={a => goalAt(map, a, week)?.name || L.roadmap.area[a]}
                orb={(a, shape) => {
                  const g = goalAt(map, a, week)
                  return <div style={areaVars(a)}><span className="rm-orb-shadow" /><GoalOrb area={a} shape={shape} share={g ? shareOf(g, map.start) : 0} hit={hits[a] ?? 0} /></div>
                }}
                onArea={a => {
                  hit(a)
                  if (!VIEW_ONLY && writing?.area !== a) setWriting({ area: a })
                }}
                onNotice={setNotice}
                noteAt={writing?.area}
                note={orb => writing && (
                  <GoalNote
                    key={`${writing.area}:${writing.from ?? ''}`}
                    map={map} area={writing.area} from={writing.from} week={week} opener={orb} today={today} records={todos.allTodos}
                    onSave={saveGoal}
                    onRemove={g => { roadmap.removeGoal(year, g); setWriting(null) }}
                    onClose={() => setWriting(null)}
                  />
                )}
              >
                <div className="rm-year">
                  <p>
                    <button onClick={() => goYear(year - 1)} disabled={year < Math.min(...years)} aria-label={L.roadmap.prevYear} title={L.roadmap.prevYear}><Icon name="left" size={26} /></button>
                    {year}
                    <button onClick={() => goYear(year + 1)} disabled={!canNext} aria-label={L.roadmap.nextYear} title={L.roadmap.nextYear}><Icon name="right" size={26} /></button>
                  </p>
                  <small>{subtitle}</small>
                  {canTry && <button className="rm-try" onClick={tryExample}>{L.roadmap.example.open}</button>}
                  {canClear && <button className="rm-clear" onClick={clearYear}>{L.roadmap.clear}</button>}
                </div>
              </RoadmapBoard>
              {past ? <CarryOver year={year} map={map} roadmap={roadmap} />
                : turning ? <NextYear key={`turn:${year}`} year={year} before={before} today={today} onStart={startYear} />
                : <RoadmapPanel
                    key={`panel:${year}`} year={year} map={map} roadmap={roadmap} today={today} week={week}
                    onGoal={(area, from) => setWriting({ area, from })}
                    review={reviewSlot} onReview={saveReview}
                    onStart={changeStart}
                    onCheck={() => setScreen({ kind: 'check' })}
                  />}
            </div>
          )}
        </div>
      </div>
      {example && (
        <div className="rm-notice rm-trying" role="status">
          {L.roadmap.example.hint}
          <button className="rm-more" onClick={() => setScreen(BOARD)}>{L.common.close}</button>
          <button className="rm-main-btn" onClick={() => startExample(example)}>{L.roadmap.example.start}</button>
        </div>
      )}
      {notice && <p className="rm-notice" role="status">{notice}</p>}
    </>
  )
}
