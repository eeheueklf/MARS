import { useMemo, useState } from 'react'
import { L } from '../i18n'
import { AREAS, type Area, type Goal, type Roadmap } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import { VIEW_ONLY } from '../hooks/useRecords'
import { WEEKS, beginOf, firstDay, goalAt, goalsAt, isLight, lastDay, nextStart, setLight, stairOf, valueOf, weekOf, weekRate, type Stair } from './roadmap'
import { GoalNumbersPop } from './GoalNumbers'
import type { Slot } from './goalEvents'
import { ReviewDay } from './ReviewDay'
import { StartDay } from './StartDay'
import { MonthMarks, StairBars, areaVars } from './StairBars'

interface Props {
  year: number
  map: Roadmap
  roadmap: RoadmapState
  today: string
  week: number                                    // 지금 주 (1 ~ 52)
  onGoal: (area: Area, from?: string) => void     // 목표 적는 화면으로 — from 이 있으면 그날부터 할 다음 목표
  review: Slot | null                             // 달력에 넣은 점검 요일과 시각
  onReview: (slot: Slot | null) => void
  onStart: (day: string) => void
  onCheck: () => void
}

const stepLabel = (step: Stair['steps'][number]): string =>
  step.date ? L.roadmap.day(new Date(step.date + 'T00:00:00')) : step.month ? L.roadmap.monthEnd(Number(step.month.slice(5))) : L.roadmap.week(step.week)

const unitOf = (g: Goal) => g.plan.kind === 'date' || g.plan.unit === L.roadmap.defaultUnit ? L.roadmap.times : g.plan.unit

// 판 아래의 계단 — 목표마다 한 줄, 52주
export function RoadmapPanel({ year, map, roadmap, today, week: now, onGoal, review, onReview, onStart, onCheck }: Props) {
  const { start } = map
  const over = today > lastDay(start, WEEKS)
  const goals = goalsAt(map, now)

  const rows = useMemo(() => AREAS.map(area => {
    const own = map.goals.filter(g => g.area === area)
    const stairs = own.map(g => stairOf(g, start))
    const rates = new Map(stairs.map((s, i) => [s, Array.from({ length: WEEKS + 1 }, (_, w) => w && w <= now ? weekRate(own[i], start, w) : null)]))
    return { area, own, stairs, rates, next: own.length ? nextStart(own, start) : undefined }
  }), [map, start, now])

  const dowOf = (day: string) => new Date(day + 'T00:00:00').getDay()
  const checkDay = review?.days[0] ?? dowOf(lastDay(start, now))
  const light = isLight(map, now)
  const [hover, setHover] = useState<number | null>(null)
  const week = hover ?? now
  const tag = [week === now && today >= beginOf(map) && !over && L.roadmap.thisWeek, isLight(map, week) && L.roadmap.lightWeek].filter(Boolean)
  const plan = goalsAt(map, week).flatMap(g => {
    const stair = stairOf(g, start)
    const cell = stair.weeks[week]
    const step = stair.steps.find(s => s.date && s.week === week)
    return cell ? `${L.roadmap.area[g.area]} ${step ? stepLabel(step) : `${cell.value}${unitOf(g)}`}` : []
  }).join(' / ')
  const [writing, setWriting] = useState<{ id: string; opener: HTMLElement } | null>(null)  // 숫자를 적고 있는 목표

  return (
    <section className="rm-card" aria-label={L.roadmap.stairs}>
      <div className="rm-card-head">
        <p><b>{[L.roadmap.weekName(week), ...tag].join(', ')}</b><span>{plan}</span></p>
        <StartDay map={map} onPick={onStart} />
        <span className="rm-span">{L.roadmap.range(new Date((week === 1 ? beginOf(map) : firstDay(start, week)) + 'T00:00:00'), new Date(lastDay(start, week) + 'T00:00:00'))}</span>
      </div>
      <div className="rm-plate">
        <div className="rm-row"><span /><MonthMarks start={start} /><span /></div>
        <div
          className="rm-rows"
          onPointerMove={e => { const at = (e.target as HTMLElement).closest<HTMLElement>('[data-week]')?.dataset.week; if (at) setHover(Number(at)) }}
          onPointerLeave={() => setHover(null)}
        >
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
                      <b>{valueOf(goal, start)}</b> {goal.plan.kind === 'change' ? '→' : '/'} {stair.total}{unitOf(goal)}
                    </button>
                    <small>{goal.ended ? L.roadmap.achieved : light && goal.lite ? goal.lite : step && L.roadmap.until(stepLabel(step), step.date ? '' : `${step.value}${unitOf(goal)}`)}</small>
                    {writing?.id === goal.id && writeWeek && (
                      <GoalNumbersPop opener={writing.opener} goal={goal} start={start} week={writeWeek} today={today} onSave={g => roadmap.saveGoal(year, g)} onClose={() => setWriting(null)} />
                    )}
                  </div>
                ) : <span />}
              </div>
            )
          })}
          <div className="rm-row rm-pointer" aria-hidden="true"><span /><div><i style={{ left: `${(week - 1) / WEEKS * 100}%` }} /></div><span /></div>
        </div>
      </div>

      {!VIEW_ONLY && !over && goals.length > 0 && (
        <div className="rm-foot">
          {light && <button className="rm-soft-btn" onClick={() => roadmap.update(year, m => setLight(m, now, 0))}>{L.roadmap.lightEnd}</button>}
          <ReviewDay review={review} onSave={onReview} />
          <button className={dowOf(today) === checkDay ? 'rm-main-btn' : 'rm-more'} onClick={onCheck}>{L.roadmap.checkOn(L.date.weekdayLong(checkDay))}</button>
        </div>
      )}
    </section>
  )
}
