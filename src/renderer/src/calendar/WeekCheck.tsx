import { useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { Goal, Roadmap, WeekNote } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import { beginOf, firstDay, goalsAt, isHard, lastDay, lightRoom, shareOf, stairOf, weekOf } from './roadmap'
import { GoalNumbers } from './GoalNumbers'
import { GoalOrb } from './GoalOrb'
import { boardOf, shapeOf } from './board'
import { areaVars } from './StairBars'

interface Props {
  year: number
  map: Roadmap
  roadmap: RoadmapState
  today: string
  week: number            // 지금 주
  first: number           // 처음 여는 주
  onLight: () => void     // 가볍게 하기 화면으로
  onDone: () => void
}

type Ask = 'helped' | 'blocked' | 'change'

// 주간 점검 — 카드 한 장에 이번 주 숫자와 세 줄 돌아보기. 적는 대로 저장된다. 앞의 주로 돌아가 볼 수 있다
export function WeekCheck({ year, map, roadmap, today, week: now, first, onLight, onDone }: Props) {
  const { start } = map
  const [week, setWeek] = useState(first)
  const from = firstDay(start, week)
  const to = lastDay(start, week)
  const goals = goalsAt(map, week).filter(g => { const s = stairOf(g, start); return week >= s.first && week <= s.last })
  const save = (g: Goal) => roadmap.saveGoal(year, g)

  // 시작일을 바꾸면 주의 첫날이 달라진다 — 그 주에 든 글을 찾는다
  const noteOf = (m: Roadmap) => m.notes?.find(n => weekOf(start, n.date) === week)
  const note = noteOf(map)
  const setNote = (key: Ask, text: string) => roadmap.update(year, m => {
    const old = noteOf(m)
    const next: WeekNote = { date: from, ...old, [key]: text || undefined }
    const rest = (m.notes ?? []).filter(n => n !== old)
    return { ...m, notes: next.helped || next.blocked || next.change ? [...rest, next] : rest }
  })

  const counted = goals.filter(g => g.plan.kind !== 'date' || stairOf(g, start).steps.some(s => s.week === week))

  const orbs = boardOf(roadmap.items, String(year), true)

  const ask = (key: Ask) => (
    <label className="rm-ask" key={key}>
      <small>{L.roadmap.ask[key]}</small>
      <input className="rm-line" value={note?.[key] ?? ''} placeholder={L.roadmap.oneLine} onChange={e => setNote(key, e.target.value)} />
    </label>
  )
  // 아직 끝나지 않은 주는 버거웠는지 보지 않는다
  const hard = isHard(map, today >= to ? week : week - 1)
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
          <small>{L.date.span(new Date((week === 1 ? beginOf(map) : from) + 'T00:00:00'), new Date(to + 'T00:00:00'))}</small>
        </header>

        {counted.length ? (
          <div className="rm-tiles">
            {counted.map(g => (
              <div key={`${g.id}:${week}`} style={areaVars(g.area)}>
                <GoalOrb area={g.area} shape={shapeOf(orbs.find(t => t.area === g.area)!)} share={shareOf(g, start)} hit={0} />
                <GoalNumbers goal={g} start={start} week={week} today={today} onSave={save} />
              </div>
            ))}
          </div>
        ) : <p className="rm-quiet">{L.roadmap.noNumbers}</p>}
        {check.map(({ g, s }) => <p key={g.id} className="rm-tip">{L.roadmap.checkNow(g.name, `${s.check!.value}${g.plan.kind === 'date' ? '' : g.plan.unit}`, g.plan.kind === 'sum')}</p>)}

        {ask('helped')}
        {ask('blocked')}
        {ask('change')}

        <footer>
          <button className="rm-soft-btn" onClick={onDone}>{L.roadmap.finish}</button>
        </footer>
      </section>
      {week === now && lightRoom(map, now) > 0 && (
        <p className="rm-hard">{hard && L.roadmap.hardNow}<button className="rm-more" onClick={onLight}>{hard ? L.roadmap.light : L.roadmap.hard}<Icon name="right" size={12} /></button></p>
      )}
    </div>
  )
}
