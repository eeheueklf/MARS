import { useLayoutEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import type { Goal } from '../types/goal'
import { addDays, daysBetween } from '../utils/date'
import { monthStarts, reachDate, share, ticks } from './roadmap'

const HEIGHT = 190
const TOP = 28       // 목표 선 위의 이름 자리
const BOTTOM = 28    // 달 이름 자리
const LEFT = 36      // 눈금 숫자 자리
const MIN_DAYS = 28  // 기록이 하루뿐이어도 가로축은 이만큼

const monthDay = (date: string) => L.date.monthDay(new Date(date + 'T00:00:00'))
const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
export const withUnit = (g: Goal, n: number) => `${number(n)}${g.unit ? (/^[a-z]/i.test(g.unit) ? ` ${g.unit}` : g.unit) : ''}`

// 목표 숫자가 자라 온 그래프 — 최근 속도로 목표에 닿을 날까지 점선을 잇는다. 지금 숫자와 목표 숫자가 모두 있을 때만 그린다
export function GoalChart({ goal, today }: { goal: Goal; today: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [over, setOver] = useState<{ x: number; y: number; text: string } | null>(null)
  useLayoutEffect(() => {
    const measure = () => setWidth(ref.current!.clientWidth)
    measure()
    const ob = new ResizeObserver(measure)
    ob.observe(ref.current!)
    return () => ob.disconnect()
  }, [])
  useLayoutEffect(() => setOver(null), [goal])

  const log = goal.log!
  const target = goal.target!
  const last = log.at(-1)!
  const reach = reachDate(goal, today)
  const note = share(goal)! >= 1 ? L.roadmap.reached
    : reach ? L.roadmap.reach(monthDay(reach))
    : log.length < 2 ? L.roadmap.firstMark : ''

  const plot = () => {
    const values = log.map(m => m.value)
    // 줄여 가는 목표는 0 부터 그리면 변화가 납작해진다 — 그때만 목표 가까이에서 시작한다
    const shrinking = target < log[0].value
    const grid = ticks(shrinking ? Math.min(target, ...values) : 0, Math.max(target, ...values))
    const [low, high] = [grid[0], grid.at(-1)!]
    const from = daysBetween(log[0].date, today) < MIN_DAYS ? addDays(today, -MIN_DAYS) : log[0].date
    const to = reach ?? today
    const right = width - 24
    const x = (date: string) => LEFT + 8 + daysBetween(from, date) / daysBetween(from, to) * (right - LEFT - 8)
    const y = (v: number) => TOP + (high - v) / (high - low) * (HEIGHT - TOP - BOTTOM)
    const dots = log.map(m => ({ ...m, x: x(m.date), y: y(m.value) }))

    return (
      <>
        <svg width={width} height={HEIGHT} role="img" aria-label={L.roadmap.chart(goal.text)}>
          {grid.map(v => (
            <g key={v}>
              {v !== target && <line className="rm-grid" x1={LEFT} x2={right} y1={y(v)} y2={y(v)} />}
              {/* 목표 숫자가 눈금 사이에 있으면 가까운 눈금 숫자는 비켜 준다 */}
              {(v === target || Math.abs(y(v) - y(target)) > 14) && <text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{number(v)}</text>}
            </g>
          ))}
          {monthStarts(from, to).map(d => <text key={d} x={x(d)} y={HEIGHT - 6} textAnchor="middle">{L.date.monthShort(Number(d.slice(5, 7)))}</text>)}
          <line className="rm-target" x1={LEFT} x2={right} y1={y(target)} y2={y(target)} />
          <text className="strong" x={LEFT} y={y(target) - 8}>{L.roadmap.targetLine} {withUnit(goal, target)}</text>
          {reach && <>
            <line className="rm-grid" x1={x(today)} x2={x(today)} y1={TOP} y2={HEIGHT - BOTTOM} />
            <text x={x(today) + 6} y={HEIGHT - BOTTOM - 8}>{L.roadmap.today}</text>
            <line className="rm-ahead" x1={x(last.date)} y1={y(last.value)} x2={x(reach)} y2={y(target)} />
            <circle className="rm-reach" cx={x(reach)} cy={y(target)} r={5} />
            <text className="strong" x={x(reach) + 6} y={y(target) - 10} textAnchor="end">{monthDay(reach)}</text>
          </>}
          <polyline className="rm-line" points={dots.map(p => `${p.x},${p.y}`).join(' ')} />
          {dots.map(p => (
            <g key={p.date} onPointerEnter={() => setOver({ x: p.x, y: p.y, text: `${monthDay(p.date)} · ${withUnit(goal, p.value)}` })} onPointerLeave={() => setOver(null)}>
              <circle cx={p.x} cy={p.y} r={12} fill="transparent" />
              <circle className="rm-dot" cx={p.x} cy={p.y} r={5} />
            </g>
          ))}
          <text className="strong" x={x(last.date) - 8} y={y(last.value) + (shrinking ? 22 : -12)} textAnchor="end">{withUnit(goal, last.value)}</text>
        </svg>
        {over && <div className={`rm-tip${over.x > width / 2 ? ' left' : ''}`} style={{ left: over.x, top: over.y }}>{over.text}</div>}
      </>
    )
  }

  return (
    <div className="rm-chart">
      {note && <p>{note}</p>}
      <div className="rm-plot" ref={ref} style={{ height: HEIGHT }}>{width > 0 && plot()}</div>
    </div>
  )
}
