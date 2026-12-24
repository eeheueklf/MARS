import { useEffect, useMemo, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { useWeekStart } from '../hooks/useSettings'
import { weekdayHeads, monthCells, shiftMonth } from './model'

interface Props {
  anchor: string
  today: string
  markedDates: Set<string>  // 점을 찍을 날 (일기를 쓴 날)
  onPick: (date: string) => void
}

export function MiniCalendar({ anchor, today, markedDates, onPick }: Props) {
  const [month, setMonth] = useState(anchor.slice(0, 7) + '-01')
  // 본문에서 다른 달로 넘어가면 미니 달력도 따라간다
  useEffect(() => setMonth(anchor.slice(0, 7) + '-01'), [anchor.slice(0, 7)])

  const weekStart = useWeekStart()
  const cells = useMemo(() => monthCells(month), [month, weekStart])
  const [y, m] = month.split('-').map(Number)

  return (
    <div className="cal-mini">
      <div className="cal-mini-head">
        <span className="cal-mini-title">{L.date.monthTitle(y, m)}</span>
        <button className="cal-mini-nav" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={L.cal.prevMonth}><Icon name="left" size={14} /></button>
        <button className="cal-mini-nav" onClick={() => setMonth(shiftMonth(month, 1))} aria-label={L.cal.nextMonth}><Icon name="right" size={14} /></button>
      </div>
      <div className="cal-mini-grid">
        {weekdayHeads(weekStart).map(w => <span key={w.dow} className="cal-mini-dow">{w.label}</span>)}
        {cells.map(d => {
          const cls = [
            'cal-mini-day',
            d.slice(0, 7) !== month.slice(0, 7) && 'other',
            d === today && 'today',
            markedDates.has(d) && 'marked',
          ].filter(Boolean).join(' ')
          return (
            <button key={d} className={cls} onClick={() => onPick(d)}>
              {Number(d.slice(8))}
            </button>
          )
        })}
      </div>
    </div>
  )
}
