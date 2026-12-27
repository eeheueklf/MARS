import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { AREAS, type Area, type BoardItem, type Goal } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import type { useTodos } from '../hooks/useTodos'
import { VIEW_ONLY } from '../hooks/useRecords'
import { type BoardHandle, RoadmapBoard } from './RoadmapBoard'
import { RoadmapPanel } from './RoadmapPanel'
import { GoalForm } from './GoalForm'
import { GoalOrb } from './GoalOrb'
import { WeekCheck } from './WeekCheck'
import { LightForm } from './LightForm'
import { AddMenu } from './AddMenu'
import { CarryOver, NextYear } from './YearTurn'
import { areaVars } from './StairBars'
import { boardOf, freeSpot, topZ } from './board'
import { WEEKS, carried, firstDay, goalAt, goalsAt, isLight, openYear, shareOf, weekOf } from './roadmap'

type Screen = { kind: 'board' } | { kind: 'goal'; area: Area; from?: string } | { kind: 'check' } | { kind: 'light' }
const BOARD: Screen = { kind: 'board' }
const STICKER = { w: 230, size: 18 }

interface Props {
  roadmap: RoadmapState
  todos: ReturnType<typeof useTodos>
  today: string
  onClose: () => void
}

// 본문 자리에 여는 로드맵 — 설정·노트처럼 달력을 잠시 대신한다.
// 위는 사진과 글을 붙이는 판, 아래는 52주의 계단과 이번 주 할 일. 목표 적기·주간 점검·가볍게 하기는 그 자리를 대신해 열린다
export function RoadmapPage({ roadmap, todos, today, onClose }: Props) {
  const { maps } = roadmap
  const [picked, setPicked] = useState<number | null>(null)
  const current = openYear(maps, today)
  const year = picked ?? current
  const map = roadmap.mapOf(year)
  const before = roadmap.mapOf(year - 1)
  const records = todos.allTodos
  const week = Math.min(WEEKS, Math.max(1, weekOf(map.start, today)))
  const goals = goalsAt(map, week)

  const turning = !map.goals.length && before.goals.length > 0
  const past = !map.goals.length && !turning && year < current
  const shown = boardOf(roadmap.items, String(year), !turning && !past)
  const years = [current, ...maps.filter(m => m.goals.length).map(m => Number(m.id)), ...roadmap.items.map(t => Number(t.year))]
  const canNext = year < Math.max(...years) || map.goals.length > 0

  const [screen, setScreen] = useState<Screen>(BOARD)
  const [hits, setHits] = useState<Partial<Record<Area, number>>>({})
  const [whose, setWhose] = useState<Area | null>(null)  // 이유를 보일 목표
  const hit = (area: Area) => setHits(h => ({ ...h, [area]: (h[area] ?? 0) + 1 }))
  const whyText = (goals.find(g => g.area === whose) ?? goals.find(g => g.why))?.why ?? ''

  const closeRef = useRef<HTMLButtonElement>(null)
  const boardRef = useRef<BoardHandle>(null)
  const fileRef = useRef<HTMLInputElement>(null)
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
    setWhose(null)
    setScreen(BOARD)
  }
  // 새 목표의 이름은 종이 스티커로 판에 붙는다
  const stickers = (named: Goal[], all: BoardItem[]) => named.reduce<BoardItem[]>((made, g) => {
    const items = [...all, ...made]
    return [...made, {
      id: crypto.randomUUID(), year: String(year), ...freeSpot(items, STICKER.w, STICKER.size * 2), ...STICKER,
      turn: made.length % 2 ? 2 : -3, z: topZ(items) + 1, text: g.name, paper: 1 + AREAS.indexOf(g.area),
    }]
  }, [])
  const saveGoal = (goal: Goal) => {
    const fresh = !map.goals.some(g => g.id === goal.id)
    roadmap.saveGoal(year, goal)
    if (fresh) roadmap.addItems(goal.name, stickers([goal], boardOf(roadmap.items, String(year), true)))
    setWhose(goal.area)
    setScreen(BOARD)
  }
  const startYear = (keep: Goal[], fresh: Area[]) => {
    const next = keep.map(g => carried(g, records, before.start, crypto.randomUUID()))
    roadmap.update(year, m => ({ ...m, start: firstDay(before.start, WEEKS + 1), direction: m.direction ?? before.direction, later: m.later ?? before.later, goals: next }))
    if (next.length) roadmap.addItems(next[0].name, stickers(next, boardOf(roadmap.items, String(year), true)))
    if (fresh.length) setScreen({ kind: 'goal', area: fresh[0] })
  }

  const subtitle = past ? L.roadmap.goodThings : turning ? L.roadmap.turnPick : today < map.start ? L.roadmap.startsOn(L.date.monthDay(new Date(map.start + 'T00:00:00'))) : isLight(map, week) ? `${L.roadmap.week(week)}, ${L.roadmap.lightWeek}` : L.roadmap.week(week)
  const inner = screen.kind === 'check' || screen.kind === 'light'
  const emptyArea = AREAS.find(a => !goalAt(map, a, week))

  return (
    <>
      <header className="cal-top rm-top">
        {/* 보드에는 해가 크게 적혀 있고, 목표 화면에는 제목과 취소가 안에 있다 */}
        {inner && <h1 className="cal-title rm-title">{L.roadmap.my(year)}</h1>}
        <div className="cal-nav">
          {!VIEW_ONLY && screen.kind === 'board' && <AddMenu items={[
            ...(!turning && !past && emptyArea ? [{ label: L.roadmap.goal, onPick: () => setScreen({ kind: 'goal', area: emptyArea }) }] : []),
            { label: L.roadmap.photo, onPick: () => fileRef.current!.click() },
            { label: L.roadmap.sticker, onPick: () => boardRef.current?.write('paper') },
            { label: L.roadmap.hand, onPick: () => boardRef.current?.write('hand') },
          ]} />}
          {inner && <button className="cal-btn" onClick={() => setScreen(BOARD)}>{L.roadmap.board}</button>}
          <button ref={closeRef} className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => {
          const files = [...e.currentTarget.files!]
          e.currentTarget.value = ''  // 같은 사진을 다시 골라도 놓이게
          if (files.length) boardRef.current?.addPhotos(files)
        }} />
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
          {screen.kind === 'goal' ? (
            <GoalForm
              map={map} area={screen.area} from={screen.from} week={week} today={today}
              onLater={text => roadmap.update(year, m => ({ ...m, later: text || undefined }))}
              onSave={saveGoal}
              onRemove={g => { roadmap.removeGoal(year, g); setScreen(BOARD) }}
              onClose={() => setScreen(BOARD)}
            />
          ) : screen.kind === 'check' ? (
            <WeekCheck year={year} map={map} roadmap={roadmap} todos={todos} today={today} week={week} onLight={() => setScreen({ kind: 'light' })} onDone={() => setScreen(BOARD)} />
          ) : screen.kind === 'light' ? (
            <LightForm year={year} map={map} roadmap={roadmap} week={week} onClose={() => setScreen(BOARD)} />
          ) : (
            <div className="rm-page">
              {!past && !turning && (
                <input
                  className="rm-direction"
                  value={map.direction ?? ''}
                  readOnly={VIEW_ONLY}
                  placeholder={VIEW_ONLY ? '' : L.roadmap.directionHint}
                  aria-label={L.roadmap.direction}
                  onChange={e => roadmap.update(year, m => ({ ...m, direction: e.target.value || undefined }))}
                />
              )}
              <RoadmapBoard
                ref={boardRef}
                key={`board:${year}`}
                year={String(year)}
                items={shown}
                roadmap={roadmap}
                whyText={whyText}
                areaName={a => goalAt(map, a, week)?.name || L.roadmap.area[a]}
                orb={a => {
                  const g = goalAt(map, a, week)
                  return <div style={areaVars(a)}><span className="rm-orb-shadow" /><GoalOrb area={a} share={g ? shareOf(g, records, map.start) : 0} hit={hits[a] ?? 0} /></div>
                }}
                onArea={a => {
                  hit(a)
                  if (goalAt(map, a, week)) setWhose(a)
                  else if (!VIEW_ONLY) setScreen({ kind: 'goal', area: a })
                }}
                onNotice={setNotice}
              >
                <div className="rm-year">
                  <p>
                    <button onClick={() => goYear(year - 1)} disabled={year < Math.min(...years)} aria-label={L.roadmap.prevYear} title={L.roadmap.prevYear}><Icon name="left" size={26} /></button>
                    {year}
                    <button onClick={() => goYear(year + 1)} disabled={!canNext} aria-label={L.roadmap.nextYear} title={L.roadmap.nextYear}><Icon name="right" size={26} /></button>
                  </p>
                  <small>{subtitle}</small>
                </div>
              </RoadmapBoard>
              {past ? <CarryOver year={year} map={map} roadmap={roadmap} />
                : turning ? <NextYear key={`turn:${year}`} year={year} before={before} todos={records} today={today} onStart={startYear} />
                : <RoadmapPanel
                    key={`panel:${year}`} year={year} map={map} roadmap={roadmap} todos={todos} today={today} week={week}
                    onGoal={(area, from) => setScreen({ kind: 'goal', area, from })}
                    onCheck={() => setScreen({ kind: 'check' })}
                    onDone={hit}
                  />}
            </div>
          )}
        </div>
      </div>
      {notice && <p className="rm-notice" role="status">{notice}</p>}
    </>
  )
}
