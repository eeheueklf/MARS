import { CSSProperties, useEffect, useMemo, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { useWeekStart } from '../hooks/useSettings'
import { expandRepeats } from '../../../shared/repeat'
import { Todo, shownColor } from '../types/todo'
import { weekdayHeads, dayColors, monthCells, shiftMonth } from './model'

interface Props {
  anchor: string
  today: string
  todos: Todo[]             // 날짜 아래에 그날 일정의 색을 점으로 찍는다 (반복 일정은 여기서 펼친다)
  markedDates: Set<string>  // 일기를 쓴 날 — 날짜 오른쪽 위에 회색 점
  onPick: (date: string) => void
}

export function MiniCalendar({ anchor, today, todos, markedDates, onPick }: Props) {
  const [month, setMonth] = useState(anchor.slice(0, 7) + '-01')
  // 본문에서 다른 달로 넘어가면 미니 달력도 따라간다
  useEffect(() => setMonth(anchor.slice(0, 7) + '-01'), [anchor.slice(0, 7)])

  const weekStart = useWeekStart()
  const cells = useMemo(() => monthCells(month), [month, weekStart])
  const colors = useMemo(() => dayColors(expandRepeats(todos, cells[0], cells[cells.length - 1]), cells), [todos, cells])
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
              {colors.get(d)!.length > 0 && (
                <span className="cal-mini-dots" aria-hidden>
                  {colors.get(d)!.map(c => <span key={c} style={{ '--ev': shownColor(c) } as CSSProperties} />)}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
