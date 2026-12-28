import { useMemo } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { useWeekStart } from '../hooks/useSettings'
import { formatShortDate } from '../utils/date'
import { monthCells, shiftMonth, weekdayHeads } from './model'

interface Props {
  month: string   // 보이는 달의 아무 날
  onMonth: (month: string) => void
  from?: string   // 칠할 날들의 처음과 끝
  to?: string
  min?: string    // 이 날 앞은 고를 수 없다
  onPick: (day: string) => void
  onOver?: (day: string | null) => void
}

// 떠 있는 칸 안의 작은 달력 — 종일 일정의 기간(RangePicker)과 반복이 끝나는 날(RepeatPicker)을 고른다
export function MonthPick({ month, onMonth, from, to, min, onPick, onOver }: Props) {
  const weekStart = useWeekStart()
  const cells = useMemo(() => monthCells(month), [month, weekStart])
  const isIn = (d: string) => !!from && !!to && d >= from && d <= to
  return (
    <>
      <div className="cal-mini-head">
        <span className="cal-mini-title">{L.date.monthTitle(Number(month.slice(0, 4)), Number(month.slice(5, 7)))}</span>
        <button className="cal-mini-nav" onClick={() => onMonth(shiftMonth(month, -1))} aria-label={L.cal.prevMonth}><Icon name="left" size={14} /></button>
        <button className="cal-mini-nav" onClick={() => onMonth(shiftMonth(month, 1))} aria-label={L.cal.nextMonth}><Icon name="right" size={14} /></button>
      </div>
      <div className="cal-mini-grid" onPointerLeave={() => onOver?.(null)}>
        {weekdayHeads(weekStart).map(w => <span key={w.dow} className="cal-mini-dow">{w.label}</span>)}
        {cells.map(d => (
          <button
            key={d}
            className={`cal-range-day${d.slice(0, 7) !== month.slice(0, 7) ? ' other' : ''}${isIn(d) ? ' in' : ''}${d === from ? ' from' : ''}${d === to ? ' to' : ''}`}
            disabled={!!min && d < min}
            onClick={() => onPick(d)}
            onPointerEnter={() => onOver?.(d)}
            onFocus={() => onOver?.(d)}
            aria-label={formatShortDate(d)}
            aria-pressed={isIn(d)}
          >{Number(d.slice(8))}</button>
        ))}
      </div>
    </>
  )
}
