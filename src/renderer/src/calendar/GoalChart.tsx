import { useLayoutEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import type { Goal } from '../types/goal'
import { addDays, daysBetween } from '../utils/date'
import { inTier, monthStarts, reachDate, share, shareAt, spread, ticks } from './roadmap'

const HEIGHT = 288
const TOP = 28       // 목표 선 위의 이름 자리
const BOTTOM = 28    // 달 이름 자리
const LEFT = 44      // 눈금 숫자 자리
const NAMES = 136    // 여럿을 그릴 때 선 끝의 이름 자리
const LABEL_GAP = 18
const MIN_DAYS = 28  // 기록이 하루뿐이어도 가로축은 이만큼

// 목표의 색 — '지금' 목표는 셋을 한 그래프에 그리므로 저마다 다른 색 (Roadmap.css 의 --goal-0 ~ 2)
export const goalColor = (g: Goal) => `var(--goal-${g.slot ?? 0})`

const monthDay = (date: string) => L.date.monthDay(new Date(date + 'T00:00:00'))
const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const withUnit = (g: Goal, n: number) => `${number(n)}${g.unit ? (/^[a-z]/i.test(g.unit) ? ` ${g.unit}` : g.unit) : ''}`

interface Props {
  goals: Goal[]
  picked?: Goal     // 고른 목표 — 없으면 '지금' 목표를 모두 그린다
  today: string
  onShowAll: () => void
}

// 목표 숫자가 자라 온 그래프. 고른 목표 하나는 제 숫자로, 여럿은 단위가 달라 목표를 100%로 맞춰 그린다.
// 목표 하나일 때는 최근 속도로 목표에 닿을 날까지 점선을 잇는다
export function GoalChart({ goals, picked, today, onShowAll }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [over, setOver] = useState<{ x: number; y: number; name: string; text: string } | null>(null)
  useLayoutEffect(() => {
    const measure = () => setWidth(ref.current!.clientWidth)
    measure()
    const ob = new ResizeObserver(measure)
    ob.observe(ref.current!)
    return () => ob.disconnect()
  }, [])
  useLayoutEffect(() => setOver(null), [picked?.id, goals])

  const drawn = (picked ? [picked] : inTier(goals, 'now')).filter(g => share(g) !== null)
  const reach = picked ? reachDate(picked, today) : null
  const note = !drawn.length ? L.roadmap.noNumber
    : !picked ? L.roadmap.allNote
    : share(picked)! >= 1 ? L.roadmap.reached
    : reach ? L.roadmap.reach(monthDay(reach))
    : picked.log!.length < 2 ? L.roadmap.firstMark : ''

  const plot = () => {
    const valueOf = (g: Goal, v: number) => picked ? v : shareAt(g, v)! * 100
    const goalLine = picked ? picked.target! : 100
    const values = drawn.flatMap(g => g.log!.map(m => valueOf(g, m.value)))
    // 줄여 가는 목표는 0 부터 그리면 변화가 납작해진다 — 그때만 목표 가까이에서 시작한다
    const shrinking = !!picked && picked.target! < picked.log![0].value
    const grid = ticks(shrinking ? Math.min(goalLine, ...values) : 0, Math.max(goalLine, ...values))
    const [low, high] = [grid[0], grid.at(-1)!]
    const first = drawn.map(g => g.log![0].date).sort()[0]
    const from = daysBetween(first, today) < MIN_DAYS ? addDays(today, -MIN_DAYS) : first
    const to = reach ?? today
    const right = width - (picked ? 44 : NAMES)
    const x = (date: string) => LEFT + 8 + daysBetween(from, date) / daysBetween(from, to) * (right - LEFT - 8)
    const y = (v: number) => TOP + (high - v) / (high - low) * (HEIGHT - TOP - BOTTOM)
    const ends = drawn.map(g => y(valueOf(g, g.log!.at(-1)!.value)))
    const names = spread(ends, LABEL_GAP, HEIGHT - BOTTOM)
    const last = picked?.log!.at(-1)

    return (
      <>
        <svg width={width} height={HEIGHT} role="img" aria-label={L.roadmap.chart(drawn.map(g => g.text).join(', '))}>
          {grid.map(v => (
            <g key={v}>
              {v !== goalLine && <line className="rm-grid" x1={LEFT} x2={right} y1={y(v)} y2={y(v)} />}
              {/* 목표 숫자가 눈금 사이에 있으면 가까운 눈금 숫자는 비켜 준다 */}
              {(v === goalLine || Math.abs(y(v) - y(goalLine)) > 14) && <text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{number(v)}{picked ? '' : '%'}</text>}
            </g>
          ))}
          {monthStarts(from, to).map(d => <text key={d} x={x(d)} y={HEIGHT - 6} textAnchor="middle">{L.date.monthShort(Number(d.slice(5, 7)))}</text>)}
          <line className="rm-target" x1={LEFT} x2={right} y1={y(goalLine)} y2={y(goalLine)} />
          <text className="strong" x={LEFT} y={y(goalLine) - 8}>{L.roadmap.targetLine}{picked && ` ${withUnit(picked, goalLine)}`}</text>
          {picked && last && reach && (
            <g style={{ color: goalColor(picked) }}>
              <line className="rm-grid" x1={x(today)} x2={x(today)} y1={TOP} y2={HEIGHT - BOTTOM} />
              <text x={x(today) + 6} y={HEIGHT - BOTTOM - 8}>{L.roadmap.today}</text>
              <line className="rm-ahead" x1={x(last.date)} y1={y(last.value)} x2={x(reach)} y2={y(goalLine)} />
              <circle className="rm-reach" cx={x(reach)} cy={y(goalLine)} r={5} />
              <text className="strong" x={x(reach)} y={y(goalLine) - 12} textAnchor="middle">{monthDay(reach)}</text>
            </g>
          )}
          {drawn.map(g => {
            const dots = g.log!.map(m => ({ ...m, x: x(m.date), y: y(valueOf(g, m.value)) }))
            return (
              <g key={g.id} style={{ color: goalColor(g) }}>
                <polyline className="rm-line" points={dots.map(p => `${p.x},${p.y}`).join(' ')} />
                {dots.map(p => (
                  <g key={p.date} onPointerEnter={() => setOver({ x: p.x, y: p.y, name: g.text, text: `${monthDay(p.date)} · ${withUnit(g, p.value)}` })} onPointerLeave={() => setOver(null)}>
                    <circle cx={p.x} cy={p.y} r={12} fill="transparent" />
                    <circle className="rm-dot" cx={p.x} cy={p.y} r={5} />
                  </g>
                ))}
              </g>
            )
          })}
          {picked && last && <text className="strong" x={x(last.date) - 8} y={y(last.value) + (shrinking ? 22 : -12)} textAnchor="end">{withUnit(picked, last.value)}</text>}
        </svg>
        {!picked && drawn.map((g, i) => (
          <div className="rm-end" key={g.id} style={{ left: right + 12, top: names[i], width: NAMES - 12 }} title={g.text}>
            <b>{Math.round(share(g)! * 100)}%</b> {g.text}
          </div>
        ))}
        {over && <div className={`rm-tip${over.x > width / 2 ? ' left' : ''}`} style={{ left: over.x, top: over.y }}><b>{over.text}</b>{over.name}</div>}
      </>
    )
  }

  return (
    <section className="rm-chart">
      <div className="rm-chart-head">
        <h2>{picked ? picked.text : L.roadmap.all}</h2>
        {picked && <button className="cal-btn" onClick={onShowAll}>{L.roadmap.showAll}</button>}
      </div>
      <p>{note}</p>
      <div className={`rm-plot${drawn.length ? '' : ' empty'}`} ref={ref} style={{ height: HEIGHT }}>
        {width > 0 && drawn.length > 0 && plot()}
      </div>
    </section>
  )
}
