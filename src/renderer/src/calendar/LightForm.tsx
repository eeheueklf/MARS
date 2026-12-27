import { useState } from 'react'
import { L } from '../i18n'
import type { Roadmap } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import { firstDay, goalsAt, lightRoom, setLight } from './roadmap'
import { areaVars } from './StairBars'

interface Props {
  year: number
  map: Roadmap
  roadmap: RoadmapState
  week: number
  onClose: () => void
}

// 가볍게 하기 — 한 주나 두 주만, 목표마다 적어 둔 가장 작은 만큼으로. 끝나면 저절로 돌아온다
export function LightForm({ year, map, roadmap, week, onClose }: Props) {
  const room = lightRoom(map, week)
  const [count, setCount] = useState(room)
  const back = L.date.shortDate(new Date(firstDay(map.start, week + count) + 'T00:00:00'))
  return (
    <div className="rm-light">
      <h2>{L.roadmap.lightTitle(count)}</h2>
      <p className="rm-sub">{L.roadmap.lightDesc(back)}</p>
      <section className="rm-card">
        <div className="rm-plate">
          {goalsAt(map, week).map(g => (
            <label key={g.id} className="rm-light-row" style={areaVars(g.area)}>
              <span className="rm-dot" /><b>{g.name}</b>
              <input className="rm-line" value={g.lite ?? ''} placeholder={L.roadmap.litePlaceholder} onChange={e => roadmap.saveGoal(year, { ...g, lite: e.target.value || undefined })} />
            </label>
          ))}
        </div>
        <div className="rm-foot">
          {room > 1 && (
            <div className="cal-seg" role="group" aria-label={L.roadmap.lightTitle(count)}>
              {[1, 2].map(n => <button key={n} className={n === count ? 'active' : ''} aria-pressed={n === count} onClick={() => setCount(n)}>{L.roadmap.weeks(n)}</button>)}
            </div>
          )}
          <button className="rm-soft-btn rm-push" onClick={onClose}>{L.roadmap.leave}</button>
          <button className="rm-main-btn" onClick={() => { roadmap.update(year, m => setLight(m, week, count)); onClose() }}>{L.roadmap.light}</button>
        </div>
      </section>
      <p className="rm-cheer">{L.roadmap.lightCheer}</p>
    </div>
  )
}
