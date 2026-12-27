import { useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { Goal, Roadmap, WeekNote } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import type { useTodos } from '../hooks/useTodos'
import { addDays, formatMinutes, parseTime } from '../utils/date'
import { DEFAULT_DURATION, endTime } from './model'
import { WEEKS, firstDay, goalsAt, isHard, lastDay, lightRoom, linkOf, linkedItems, shareOf, stairOf, type LinkedItem } from './roadmap'
import { GoalNumbers } from './GoalNumbers'
import { GoalOrb } from './GoalOrb'
import { boardOf, shapeOf } from './board'
import { areaVars } from './StairBars'

interface Props {
  year: number
  map: Roadmap
  roadmap: RoadmapState
  todos: ReturnType<typeof useTodos>
  today: string
  week: number            // 지금 주
  onLight: () => void     // 가볍게 하기 화면으로
  onDone: () => void
}

type Ask = 'helped' | 'blocked' | 'change'

// 주간 점검 — 카드 한 장에 이번 주 숫자, 세 줄 돌아보기, 다음 주에 할 때. 적는 대로 저장된다. 앞의 주로 돌아가 볼 수 있다
export function WeekCheck({ year, map, roadmap, todos, today, week: now, onLight, onDone }: Props) {
  const { start } = map
  const [week, setWeek] = useState(now)
  const [times, setTimes] = useState<Record<string, string>>({})   // 다음 주 할 일 → 달력에 넣을 시각
  const [skip, setSkip] = useState<string[]>([])                    // 달력에 넣지 않을 정한 날
  const records = todos.allTodos
  const from = firstDay(start, week)
  const to = lastDay(start, week)
  const goals = goalsAt(map, week).filter(g => { const s = stairOf(g, start); return week >= s.first && week <= s.last })
  const save = (g: Goal) => roadmap.saveGoal(year, g)

  const note = map.notes?.find(n => n.date === from)
  const setNote = (key: Ask, text: string) => roadmap.update(year, m => {
    const next: WeekNote = { ...m.notes?.find(n => n.date === from), date: from, [key]: text || undefined }
    const rest = (m.notes ?? []).filter(n => n.date !== from)
    return { ...m, notes: next.helped || next.blocked || next.change ? [...rest, next] : rest }
  })

  // 다음 주 — 이어진 할 일은 이름마다 한 줄로 모으고, 정한 날은 그 앞이라도 다음 것을 보인다
  const nextFrom = addDays(to, 1)
  const nextGoals = week < WEEKS ? goalsAt(map, week + 1) : []
  const events = linkedItems(records, nextGoals, nextFrom, lastDay(start, WEEKS)).filter(i => i.event)
  const inCalendar = (text: string, date: string) => events.some(e => e.text === text && e.date === date)
  const plans = new Map<string, LinkedItem[]>()
  for (const i of week < WEEKS ? linkedItems(records, nextGoals, nextFrom, addDays(nextFrom, 6)) : []) if (!i.event) plans.set(i.todoId, [...(plans.get(i.todoId) ?? []), i])
  const dates = nextGoals.flatMap(goal => {
    const step = goal.plan.kind === 'date' ? stairOf(goal, start).steps.find(s => s.date! >= nextFrom) : undefined
    return step ? [{ goal, date: step.date!, there: inCalendar(goal.name, step.date!) }] : []
  })
  const finish = () => {
    for (const items of plans.values()) {
      const time = times[items[0].todoId]
      if (!time) continue
      const end = endTime(parseTime(time) + DEFAULT_DURATION)
      for (const i of items) if (!inCalendar(i.text, i.date)) todos.addEvent({ text: i.text, date: i.date, start: formatMinutes(parseTime(time)), end, goal: linkOf(i.goal) })
    }
    for (const { goal, date, there } of dates) if (!there && !skip.includes(goal.id)) todos.addEvent({ text: goal.name, date, goal: linkOf(goal) })
    onDone()
  }
  const puts = dates.some(d => !d.there && !skip.includes(d.goal.id)) || [...plans.keys()].some(id => times[id])

  const counted = goals.filter(g => g.plan.kind !== 'date' || stairOf(g, start).steps.some(s => s.week === week))

  const orbs = boardOf(roadmap.items, String(year), true)

  const ask = (key: Ask) => (
    <label className="rm-ask" key={key}>
      <small>{L.roadmap.ask[key]}</small>
      <input className="rm-line" value={note?.[key] ?? ''} placeholder={L.roadmap.oneLine} onChange={e => setNote(key, e.target.value)} />
    </label>
  )
  // 아직 끝나지 않은 주는 버거웠는지 보지 않는다
  const hard = isHard(map, records, today >= to ? week : week - 1)
  const check = goals.map(g => ({ g, s: stairOf(g, start) })).filter(({ s }) => s.check?.week === week)

  return (
    <div className="rm-check">
      <section className="rm-sheet-card" aria-label={L.roadmap.checkTitle}>
        <header>
          <div>
            <button className="cal-icon-btn" disabled={week <= 1} onClick={() => setWeek(week - 1)} title={L.roadmap.prevWeek} aria-label={L.roadmap.prevWeek}><Icon name="left" /></button>
            <h2>{L.roadmap.week(week)}</h2>
            <button className="cal-icon-btn" disabled={week >= now} onClick={() => setWeek(week + 1)} title={L.roadmap.nextWeek} aria-label={L.roadmap.nextWeek}><Icon name="right" /></button>
          </div>
          <small>{L.date.span(new Date(from + 'T00:00:00'), new Date(to + 'T00:00:00'))}</small>
        </header>

        {counted.length ? (
          <div className="rm-tiles">
            {counted.map(g => (
              <div key={`${g.id}:${week}`} style={areaVars(g.area)}>
                <GoalOrb area={g.area} shape={shapeOf(orbs.find(t => t.area === g.area)!)} share={shareOf(g, records, start)} hit={0} />
                <GoalNumbers goal={g} start={start} week={week} today={today} records={records} onSave={save} />
              </div>
            ))}
          </div>
        ) : <p className="rm-quiet">{L.roadmap.noNumbers}</p>}
        {check.map(({ g, s }) => <p key={g.id} className="rm-tip">{L.roadmap.checkNow(g.name, `${s.check!.value}${g.plan.kind === 'date' ? '' : g.plan.unit}`, g.plan.kind === 'sum')}</p>)}

        {ask('helped')}
        {ask('blocked')}
        {ask('change')}

        <footer>
          <div>
            <small>{L.roadmap.nextPlans}</small>
            {[...plans.values()].map(items => (
              <label key={items[0].todoId} className="rm-plan-row" style={areaVars(items[0].goal.area)}>
                <span className="rm-dot" />
                <span>{items[0].text} <small>{items.map(i => L.date.weekdays[new Date(i.date + 'T00:00:00').getDay()]).join('·')}</small></span>
                <input type="time" aria-label={`${items[0].text} ${L.common.time}`} value={times[items[0].todoId] ?? ''} onChange={e => setTimes({ ...times, [items[0].todoId]: e.target.value })} />
              </label>
            ))}
            {dates.map(({ goal, date, there }) => (
              <label key={goal.id} className="rm-plan-row" style={areaVars(goal.area)}>
                <span className="rm-dot" />
                <span>{goal.name} <small>{L.date.shortDate(new Date(date + 'T00:00:00'))}{there && `, ${L.roadmap.inCalendar}`}</small></span>
                {!there && <input type="checkbox" checked={!skip.includes(goal.id)} aria-label={`${goal.name} ${L.roadmap.putInCalendar}`} onChange={() => setSkip(skip.includes(goal.id) ? skip.filter(x => x !== goal.id) : [...skip, goal.id])} />}
              </label>
            ))}
            {!plans.size && !dates.length && <p className="rm-quiet">{L.roadmap.noNext}</p>}
            {plans.size > 0 && ![...plans.keys()].some(id => times[id]) && <p className="rm-quiet">{L.roadmap.timeHint}</p>}
          </div>
          <button className="rm-soft-btn" onClick={finish}>{puts ? L.roadmap.finishPut : L.roadmap.finish}</button>
        </footer>
      </section>
      {week === now && lightRoom(map, now) > 0 && (
        <p className="rm-hard">{hard && L.roadmap.hardNow}<button className="rm-more" onClick={onLight}>{hard ? L.roadmap.light : L.roadmap.hard}<Icon name="right" size={12} /></button></p>
      )}
    </div>
  )
}
