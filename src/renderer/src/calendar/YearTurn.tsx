import { useState } from 'react'
import { L } from '../i18n'
import { AREAS, type Area, type Goal, type Roadmap } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import { VIEW_ONLY } from '../hooks/useRecords'
import type { Todo } from '../types/todo'
import { WEEKS, canStartNext, goalAt, shareOf } from './roadmap'
import { areaVars } from './StairBars'

type Choice = 'keep' | 'new' | 'rest'
const CHOICES: Choice[] = ['keep', 'new', 'rest']

// 다음 해를 시작하기 — 지난해의 목표마다 이어 갈지, 새로 적을지, 쉴지 고른다. 지난해의 마지막 주부터 시작할 수 있다
export function NextYear({ year, before, todos, today, onStart }: {
  year: number
  before: Roadmap
  todos: Todo[]
  today: string
  onStart: (keep: Goal[], fresh: Area[]) => void
}) {
  const goals = AREAS.flatMap(a => goalAt(before, a, WEEKS) ?? [])
  const [picked, setPicked] = useState<Partial<Record<Area, Choice>>>({})
  const choice = (g: Goal): Choice => picked[g.area] ?? (g.ended || shareOf(g, todos, before.start) >= 1 ? 'new' : 'keep')
  const open = canStartNext(before, today)
  return (
    <section className="rm-card">
      <div className="rm-card-head"><p><b>{L.roadmap.turnTitle(year - 1)}</b></p>{!open && <span className="rm-span">{L.roadmap.turnOpens(year - 1)}</span>}</div>
      <div className="rm-plate">
        {goals.map(g => (
          <div key={g.id} className="rm-turn-row" style={areaVars(g.area)}>
            <span className="rm-dot" /><b>{L.roadmap.area[g.area]}</b><span>{g.name}</span>
            <div className="cal-seg" role="group" aria-label={g.name}>
              {CHOICES.map(c => <button key={c} className={choice(g) === c ? 'active' : ''} aria-pressed={choice(g) === c} disabled={VIEW_ONLY} onClick={() => setPicked({ ...picked, [g.area]: c })}>{L.roadmap.turn[c]}</button>)}
            </div>
          </div>
        ))}
      </div>
      <div className="rm-foot">
        <span className="rm-quiet">{L.roadmap.turnKeeps(year - 1)}</span>
        {!VIEW_ONLY && <button className="rm-main-btn" disabled={!open} onClick={() => onStart(goals.filter(g => choice(g) === 'keep'), goals.filter(g => choice(g) === 'new').map(g => g.area))}>{L.roadmap.turnStart(year)}</button>}
      </div>
    </section>
  )
}

const ROWS = 3

// 로드맵을 쓰기 전의 해 — 좋았던 일의 사진과 글을 판에 놓고, 다음 해로 가져가는 것을 아래에 적는다
export function CarryOver({ year, map, roadmap }: { year: number; map: Roadmap; roadmap: RoadmapState }) {
  const rows = Array.from({ length: ROWS }, (_, i) => map.carry?.[i] ?? { from: '', to: '' })
  const set = (at: number, patch: Partial<{ from: string; to: string }>) => roadmap.update(year, m => ({
    ...m, carry: Array.from({ length: ROWS }, (_, i) => ({ from: '', to: '', ...m.carry?.[i], ...(i === at ? patch : {}) })),
  }))
  return (
    <section className="rm-card">
      <div className="rm-card-head"><p><b>{L.roadmap.carryTitle(year + 1)}</b></p></div>
      <div className="rm-plate">
        {rows.map((r, i) => (
          <div key={i} className="rm-carry-row">
            <input className="rm-line" readOnly={VIEW_ONLY} value={r.from} placeholder={L.roadmap.carryFrom} aria-label={L.roadmap.carryFrom} onChange={e => set(i, { from: e.target.value })} />
            <span>→</span>
            <input className="rm-line" readOnly={VIEW_ONLY} value={r.to} placeholder={L.roadmap.carryTo} aria-label={L.roadmap.carryTo} onChange={e => set(i, { to: e.target.value })} />
          </div>
        ))}
      </div>
    </section>
  )
}
