import { useEffect, useRef } from 'react'
import { L } from '../i18n'
import { CheckBox } from '../components/CheckBox'
import { NumberField } from '../components/NumberField'
import { useDismiss } from '../hooks/useDismiss'
import type { Goal } from '../types/goal'
import { doneDates, firstDay, lastDay, setMark, setWeekMark, stairOf, sumInMonth, weekMark, weekMonth } from './roadmap'
import { areaVars } from './StairBars'

interface Props {
  goal: Goal
  start: string
  week: number      // 숫자를 적을 주
  today: string
  onSave: (goal: Goal) => void
}

// 목표 하나의 그 주 숫자를 적는 줄 — 주간 점검과 판의 숫자를 눌러 뜨는 칸이 같이 쓴다
export function GoalNumbers({ goal: g, start, week, today, onSave }: Props) {
  const from = firstDay(start, week)
  const to = lastDay(start, week)
  const mark = weekMark(g, start, week)
  const saveMark = (v: number | null) => onSave(setWeekMark(g, start, week, today >= from && today <= to ? today : to, v))

  if (g.plan.kind === 'sum') return (
    <div className="rm-number-row" style={areaVars(g.area)}>
      <span className="rm-dot" /><span>{g.name}</span>
      <NumberField value={mark ?? 0} label={g.name} onChange={saveMark} />
      <em>{g.plan.monthly && `${L.roadmap.inMonth(Number(weekMonth(start, from).slice(5)), sumInMonth(g, start, week))} `}/ {g.plan.per}{g.plan.unit}</em>
    </div>
  )

  if (g.plan.kind === 'change') return (
    <div className="rm-number-row" style={areaVars(g.area)}>
      <span className="rm-dot" /><span>{L.roadmap.measure(g.name)}</span>
      <NumberField value={mark} label={L.roadmap.measure(g.name)} onChange={saveMark} />
      <em>{g.plan.unit}</em>
    </div>
  )

  const step = stairOf(g, start).steps.find(s => s.week === week)
  if (!step) return null
  const done = doneDates(g, start).includes(step.date!)
  return (
    <label className="rm-number-row" style={areaVars(g.area)}>
      <span className="rm-dot" /><span>{g.name}</span>
      <span className="check-round"><CheckBox checked={done} disabled={step.date! > today} onChange={() => onSave(setMark(g, step.date!, done ? null : 1))} /></span>
      <em>{L.date.monthDay(new Date(step.date + 'T00:00:00'))}</em>
    </label>
  )
}

// 판의 숫자를 눌러 뜨는 칸 — Enter 나 바깥을 누르면 넣고 닫는다
export function GoalNumbersPop({ opener, onClose, ...numbers }: Props & { opener: HTMLElement; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, true, onClose, opener)
  useEffect(() => {
    const input = ref.current!.querySelector('input')
    input?.focus()
    input?.select()
  }, [])
  return (
    <div ref={ref} className="rm-value-pop" role="dialog" aria-label={numbers.goal.name} onKeyDown={e => { if (e.key === 'Enter') onClose() }}>
      <small>{L.roadmap.week(numbers.week)}</small>
      <GoalNumbers {...numbers} />
    </div>
  )
}
