import type { Area } from '../types/goal'
import { L } from '../i18n'
import { CHECK_WEEK, WEEKS, isRest, monthsOf, weekOf, type Stair } from './roadmap'

export const areaVars = (area: Area): React.CSSProperties =>
  ({ '--goal': `var(--goal-${area})`, '--goal-soft': `var(--goal-${area}-soft)` }) as React.CSSProperties

// 52주의 계단 — 칸의 높이가 그 주까지 갈 곳, 안에 찬 색이 그 주에 한 만큼. 한 줄에 목표가 둘일 수 있다 (앞의 것이 끝나고 시작한 것)
export function StairBars({ stairs, rests = true, rate }: { stairs: Stair[]; rests?: boolean; rate?: (stair: Stair, week: number) => number | null }) {
  return (
    <div className="rm-cells">
      {Array.from({ length: WEEKS }, (_, i) => {
        const week = i + 1
        const stair = stairs.find(s => s.weeks[week])
        const cell = stair?.weeks[week]
        const rest = rests && isRest(week)
        const done = (cell && !rest && rate?.(stair!, week)) || 0
        return (
          <i key={week} data-week={week}>
            {cell && <u className={rest ? 'rest' : ''} style={{ height: `${rest ? 14 : cell.height * 100}%`, '--done': `${done * 100}%` } as React.CSSProperties} />}
          </i>
        )
      })}
    </div>
  )
}

const left = (week: number) => `${(week - 1) / WEEKS * 100}%`

export function MonthMarks({ start }: { start: string }) {
  return (
    <div className="rm-marks">
      {monthsOf(start).map((ym, i) => <span key={ym} style={{ left: left(i ? weekOf(start, `${ym}-01`) : 1) }}>{L.date.monthShort(Number(ym.slice(5)))}</span>)}
    </div>
  )
}

export function WeekMarks() {
  const marks = [CHECK_WEEK, ...Array.from({ length: WEEKS }, (_, i) => i + 1).filter(isRest)]
  return (
    <div className="rm-marks rm-week-marks">
      {marks.map(w => <span key={w} style={{ left: left(w + 0.5) }}>{w === CHECK_WEEK ? L.roadmap.checkMark : L.roadmap.restMark}</span>)}
    </div>
  )
}
