import { useMemo, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { AREAS, type Area, type Goal, type Roadmap } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import type { useTodos } from '../hooks/useTodos'
import { VIEW_ONLY } from '../hooks/useRecords'
import { WEEKS, doneDates, firstDay, goalAt, goalsAt, isLight, isRest, lastDay, linkedItems, nextStart, setLight, setMark, stairOf, valueOf, weekOf, weekRate, type Stair } from './roadmap'
import { MonthMarks, StairBars, WeekMarks, areaVars } from './StairBars'
import { GoalTodos } from './GoalTodos'
import { StartField } from './StartField'

interface Props {
  year: number
  map: Roadmap
  roadmap: RoadmapState
  todos: ReturnType<typeof useTodos>
  today: string
  week: number                                    // 지금 주 (1 ~ 52)
  onGoal: (area: Area, from?: string) => void     // 목표 적는 화면으로 — from 이 있으면 그날부터 할 다음 목표
  onCheck: () => void
  onDone: (area: Area) => void                    // 하나를 해냈다 — 그 아이콘이 출렁인다
}

export const stepLabel = (step: Stair['steps'][number]): string =>
  step.date ? L.roadmap.day(new Date(step.date + 'T00:00:00')) : step.month ? L.roadmap.monthEnd(Number(step.month.slice(5))) : L.roadmap.week(step.week)

const unitOf = (g: Goal) => g.plan.kind === 'date' ? L.roadmap.times : g.plan.unit
const has = (g: Goal, start: string, week: number) => !!stairOf(g, start).weeks[week]

// 판 아래의 계단 — 목표마다 한 줄, 52주. 아래에는 오늘 할 일을 둔다.
// 자세히 를 열면 이번 주에 할 일과 마우스를 올린 주에 갈 곳, 시작일, 다음 목표, 할 일 잇기가 나온다
export function RoadmapPanel({ year, map, roadmap, todos, today, week: now, onGoal, onCheck, onDone }: Props) {
  const { start } = map
  const records = todos.allTodos
  const [hover, setHover] = useState<number | null>(null)
  const [open, setOpen] = useState(false)
  const week = (open && hover) || now
  const started = today >= start
  const over = today > lastDay(start, WEEKS)
  const goals = goalsAt(map, now)

  const rows = useMemo(() => AREAS.map(area => {
    const own = map.goals.filter(g => g.area === area)
    const stairs = own.map(g => stairOf(g, start))
    const rates = new Map(stairs.map((s, i) => [s, Array.from({ length: WEEKS + 1 }, (_, w) => w && w <= now ? weekRate(own[i], records, start, w) : null)]))
    return { area, own, stairs, rates, next: own.length ? nextStart(own, start) : undefined }
  }), [map, records, start, now])

  const from = firstDay(start, now)
  const to = lastDay(start, now)
  const items = linkedItems(records, goals, from, to).filter(i => !(i.event && i.goal.plan.kind === 'date'))  // 정한 날은 아래 dates 가 보인다
  const dates = goals.flatMap(goal => goal.plan.kind !== 'date' ? [] :
    stairOf(goal, start).steps.filter(s => s.week === now).map(s => ({ goal, date: s.date!, done: doneDates(goal, start).includes(s.date!) })))
  const light = isLight(map, now)

  const chip = (key: string, goal: Goal, text: string, date: string, done: boolean, onToggle?: () => void) => (
    <button
      key={key}
      className={`rm-todo${done ? ' done' : ''}${onToggle ? '' : ' plain'}`}
      style={areaVars(goal.area)}
      aria-pressed={onToggle ? done : undefined}
      disabled={VIEW_ONLY || !onToggle || date > today}
      onClick={() => { onToggle!(); if (!done) onDone(goal.area) }}
    >
      {onToggle && <i><Icon name="check" size={11} /></i>}
      {L.date.weekdays[new Date(date + 'T00:00:00').getDay()]} {text}
    </button>
  )

  const summary = goalsAt(map, week).filter(g => has(g, start, week)).map(g => {
    const stair = stairOf(g, start)
    const step = stair.steps.find(s => s.week === week && s.date)
    const target = step ? stepLabel(step) : `${stair.weeks[week]!.value}${unitOf(g)}`
    const check = stair.check?.week === week ? ` (${L.roadmap.checkAt(`${stair.check.value}${unitOf(g)}`, g.plan.kind === 'sum')})` : ''
    return `${L.roadmap.area[g.area]} ${target}${check}`
  }).join(' / ')
  const tag = week === now && started && !over ? (light ? L.roadmap.lightWeek : L.roadmap.thisWeek) : isRest(week) ? L.roadmap.restWeek : isLight(map, week) ? L.roadmap.lightWeek : ''

  return (
    <section className="rm-card" aria-label={L.roadmap.stairs}>
      {open && <div className="rm-card-head">
        <p><b>{L.roadmap.week(week)}{tag && `, ${tag}`}</b> <span>{summary}</span></p>
        <label className="rm-start">
          {L.roadmap.start}
          <StartField year={year} value={start} onChange={day => roadmap.update(year, m => ({ ...m, start: day }))} />
        </label>
        <span className="rm-span">{L.date.span(new Date(firstDay(start, week) + 'T00:00:00'), new Date(lastDay(start, week) + 'T00:00:00'))}</span>
      </div>}

      <div className="rm-plate">
        <div className="rm-row"><span /><MonthMarks start={start} /><span /></div>
        <div className="rm-rows" onPointerMove={e => { const w = (e.target as HTMLElement).closest<HTMLElement>('[data-week]')?.dataset.week; if (w) setHover(Number(w)) }} onPointerLeave={() => setHover(null)}>
          {rows.map(({ area, own, stairs, rates, next }) => {
            const goal = goalAt(map, area, now)
            const stair = goal && stairOf(goal, start)
            const step = stair && (stair.steps.find(s => s.week >= now) ?? stair.steps.at(-1))
            return (
              <div key={area} className="rm-row" style={areaVars(area)}>
                <button className="rm-row-name" onClick={() => onGoal(area)} disabled={VIEW_ONLY} title={goal?.name}>
                  <span className="rm-dot" /><b>{L.roadmap.area[area]}</b>{goal && <span>{goal.name}</span>}
                </button>
                {own.length ? (
                  <div className="rm-lane">
                    <StairBars stairs={stairs} rests={own.some(g => g.plan.kind !== 'date')} rate={(s, w) => rates.get(s)![w]} />
                    {open && next && !VIEW_ONLY && !over && (
                      <button className="rm-next" style={{ left: `${(weekOf(start, next) - 1) / WEEKS * 100}%` }} onClick={() => onGoal(area, next)}>+ {L.roadmap.nextGoal}</button>
                    )}
                  </div>
                ) : VIEW_ONLY || over ? <span /> : <button className="rm-first" onClick={() => onGoal(area)}>+ {L.roadmap.writeGoal}</button>}
                {goal && stair ? (
                  <span className="rm-value">
                    <span>
                      <b>{valueOf(goal, records, start)}</b> {goal.plan.kind === 'change' ? '→' : '/'} {stair.total}{unitOf(goal)}
                    </span>
                    {open && <small>{goal.ended ? L.roadmap.achieved : light && goal.lite ? goal.lite : step && L.roadmap.until(stepLabel(step), step.date ? '' : `${step.value}${unitOf(goal)}`)}</small>}
                  </span>
                ) : <span />}
              </div>
            )
          })}
          <div className="rm-row rm-pointer" aria-hidden="true"><span /><div><i style={{ left: `${(week - 1) / WEEKS * 100}%` }} /></div><span /></div>
        </div>
        {open && <div className="rm-row"><span /><WeekMarks /><span /></div>}
      </div>

      {!over && (
        <div className="rm-foot">
          {items.filter(i => open || i.date === today).map(i => chip(i.id, i.goal, i.text, i.date, i.done, i.event ? undefined : () => todos.patchTodo(i.id, { done: !i.done })))}
          {dates.filter(d => open || d.date === today).map(({ goal, date, done }) => chip(goal.id, goal, goal.name, date, done, () => roadmap.saveGoal(year, setMark(goal, date, done ? null : 1))))}
          {!VIEW_ONLY && goals.length > 0 && <>
            {!open && !items.length && goals.some(g => g.plan.kind !== 'date') && <button className="rm-soft-btn" onClick={() => setOpen(true)}>+ {L.roadmap.linkTodo}</button>}
            {open && light && <button className="rm-soft-btn" onClick={() => roadmap.update(year, m => setLight(m, now, 0))}>{L.roadmap.lightEnd}</button>}
            {(open || today === to) && <button className="rm-main-btn" onClick={onCheck}>{L.roadmap.checkOn(L.date.weekdayLong(new Date(to + 'T00:00:00').getDay()))}</button>}
          </>}
          <button className="rm-more" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? L.roadmap.less : L.roadmap.more}</button>
        </div>
      )}
      {open && !over && !VIEW_ONLY && <GoalTodos goals={goals} todos={todos} from={today > from ? today : from} today={today} />}
    </section>
  )
}
