import { useMemo, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { AREAS, type Area, type Goal, type Roadmap } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import type { useTodos } from '../hooks/useTodos'
import { VIEW_ONLY } from '../hooks/useRecords'
import { WEEKS, doneDates, goalAt, goalsAt, isLight, lastDay, linkOf, linkedItems, nextStart, setLight, setMark, stairOf, valueOf, weekOf, weekRate, type Stair } from './roadmap'
import { GoalNumbersPop } from './GoalNumbers'
import { MonthMarks, StairBars, WeekMarks, areaVars } from './StairBars'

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

const stepLabel = (step: Stair['steps'][number]): string =>
  step.date ? L.roadmap.day(new Date(step.date + 'T00:00:00')) : step.month ? L.roadmap.monthEnd(Number(step.month.slice(5))) : L.roadmap.week(step.week)

const unitOf = (g: Goal) => g.plan.kind === 'date' || g.plan.unit === L.roadmap.defaultUnit ? L.roadmap.times : g.plan.unit

// 판 아래의 계단 — 목표마다 한 줄, 52주. 아래에는 이어진 오늘 할 일을 둔다 (잇기는 할 일 목록과 달력의 깃발 버튼에서)
export function RoadmapPanel({ year, map, roadmap, todos, today, week: now, onGoal, onCheck, onDone }: Props) {
  const { start } = map
  const records = todos.allTodos
  const over = today > lastDay(start, WEEKS)
  const goals = goalsAt(map, now)

  const rows = useMemo(() => AREAS.map(area => {
    const own = map.goals.filter(g => g.area === area)
    const stairs = own.map(g => stairOf(g, start))
    const rates = new Map(stairs.map((s, i) => [s, Array.from({ length: WEEKS + 1 }, (_, w) => w && w <= now ? weekRate(own[i], records, start, w) : null)]))
    return { area, own, stairs, rates, next: own.length ? nextStart(own, start) : undefined }
  }), [map, records, start, now])

  const to = lastDay(start, now)
  const items = linkedItems(records, goals, today, today).filter(i => !(i.event && i.goal.plan.kind === 'date'))  // 정한 날은 아래 dates 가 보인다
  const dates = goals.flatMap(goal => goal.plan.kind !== 'date' ? [] :
    stairOf(goal, start).steps.filter(s => s.date === today).map(s => ({ goal, date: s.date!, done: doneDates(goal, start).includes(s.date!) })))
  const light = isLight(map, now)
  const [writing, setWriting] = useState<{ id: string; opener: HTMLElement } | null>(null)  // 숫자를 적고 있는 목표

  const chip = (key: string, goal: Goal, text: string, done: boolean, onToggle?: () => void) => (
    <button
      key={key}
      className={`rm-todo${done ? ' done' : ''}${onToggle ? '' : ' plain'}`}
      style={areaVars(goal.area)}
      aria-pressed={onToggle ? done : undefined}
      disabled={VIEW_ONLY || !onToggle}
      onClick={() => { onToggle!(); if (!done) onDone(goal.area) }}
    >
      {onToggle && <i><Icon name="check" size={11} /></i>}
      {text}
    </button>
  )

  return (
    <section className="rm-card" aria-label={L.roadmap.stairs}>
      <div className="rm-plate">
        <div className="rm-row"><span /><MonthMarks start={start} /><span /></div>
        <div className="rm-rows">
          {rows.map(({ area, own, stairs, rates, next }) => {
            const goal = goalAt(map, area, now)
            const stair = goal && stairOf(goal, start)
            const step = stair && (stair.steps.find(s => s.week >= now) ?? stair.steps.at(-1))
            // 정한 날 목표는 마지막으로 지난 날을, 나머지는 이번 주를 적는다
            const writeWeek = !goal || !stair || goal.ended ? undefined
              : goal.plan.kind === 'date' ? stair.steps.findLast(s => s.date! <= today)?.week
                : now >= stair.first && now <= stair.last ? now : undefined
            return (
              <div key={area} className="rm-row" style={areaVars(area)}>
                <button className="rm-row-name" onClick={() => onGoal(area)} disabled={VIEW_ONLY} title={goal?.name}>
                  <span className="rm-dot" /><b>{L.roadmap.area[area]}</b>{goal && <span>{goal.name}</span>}
                </button>
                {own.length ? (
                  <div className="rm-lane">
                    <StairBars stairs={stairs} rests={own.some(g => g.plan.kind !== 'date')} rate={(s, w) => rates.get(s)![w]} />
                    {next && !VIEW_ONLY && !over && (
                      <button className={`rm-next${goal && stair && (goal.ended || now > stair.last) ? ' due' : ''}`} style={{ left: `${(weekOf(start, next) - 1) / WEEKS * 100}%` }} onClick={() => onGoal(area, next)}>+ {L.roadmap.nextGoal}</button>
                    )}
                  </div>
                ) : VIEW_ONLY || over ? <span /> : <button className="rm-first" onClick={() => onGoal(area)}>+ {L.roadmap.writeGoal}</button>}
                {goal && stair ? (
                  <div className="rm-value">
                    <button
                      disabled={VIEW_ONLY || over || !writeWeek}
                      onClick={e => setWriting(writing?.id === goal.id ? null : { id: goal.id, opener: e.currentTarget })}
                      aria-expanded={writing?.id === goal.id}
                      title={L.roadmap.writeNumber}
                    >
                      <b>{valueOf(goal, records, start)}</b> {goal.plan.kind === 'change' ? '→' : '/'} {stair.total}{unitOf(goal)}
                    </button>
                    <small>{goal.ended ? L.roadmap.achieved : light && goal.lite ? goal.lite : step && L.roadmap.until(stepLabel(step), step.date ? '' : `${step.value}${unitOf(goal)}`)}</small>
                    {writing?.id === goal.id && writeWeek && (
                      <GoalNumbersPop opener={writing.opener} goal={goal} start={start} week={writeWeek} today={today} records={records} onSave={g => roadmap.saveGoal(year, g)} onClose={() => setWriting(null)} />
                    )}
                  </div>
                ) : <span />}
              </div>
            )
          })}
          <div className="rm-row rm-pointer" aria-hidden="true"><span /><div><i style={{ left: `${(now - 1) / WEEKS * 100}%` }} /></div><span /></div>
        </div>
        <div className="rm-row"><span /><WeekMarks /><span /></div>
      </div>

      {!over && goals.length > 0 && (
        <div className="rm-foot">
          {items.map(i => chip(i.id, i.goal, i.text, i.done, i.event ? undefined : () => todos.patchTodo(i.id, { done: !i.done })))}
          {dates.map(({ goal, date, done }) => chip(goal.id, goal, goal.name, done, () => roadmap.saveGoal(year, setMark(goal, date, done ? null : 1))))}
          {!VIEW_ONLY && <>
            {!records.some(t => goals.some(g => t.goal === linkOf(g))) && <span className="rm-quiet">{L.roadmap.linkHint}</span>}
            {light && <button className="rm-soft-btn" onClick={() => roadmap.update(year, m => setLight(m, now, 0))}>{L.roadmap.lightEnd}</button>}
            <button className={today === to ? 'rm-main-btn' : 'rm-more'} onClick={onCheck}>{L.roadmap.checkOn(L.date.weekdayLong(new Date(to + 'T00:00:00').getDay()))}</button>
          </>}
        </div>
      )}
    </section>
  )
}
