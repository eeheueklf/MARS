import { useEffect, useState } from 'react'
import { WEEKDAYS, monthCells, shiftMonth } from './model'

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

  const cells = monthCells(month)
  const [y, m] = month.split('-').map(Number)

  return (
    <div className="cal-mini">
      <div className="cal-mini-head">
        <span className="cal-mini-title">{y}년 {m}월</span>
        <button className="cal-mini-nav" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="이전 달">‹</button>
        <button className="cal-mini-nav" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="다음 달">›</button>
      </div>
      <div className="cal-mini-grid">
        {WEEKDAYS.map(w => <span key={w} className="cal-mini-dow">{w}</span>)}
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
