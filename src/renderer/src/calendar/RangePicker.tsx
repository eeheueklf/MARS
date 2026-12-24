import { useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { useDismiss } from '../hooks/useDismiss'
import { useWeekStart } from '../hooks/useSettings'
import { addDays, daysBetween, formatShortDate } from '../utils/date'
import { monthCells, shiftMonth, weekdayHeads } from './model'

const PRESETS = [1, 3, 7, 14]

interface Props {
  start: string
  end: string
  onChange: (start: string, end: string) => void
}

const day = (d: string) => new Date(d + 'T00:00:00')

// 종일 일정의 기간 고르기 — 막대의 날짜를 누르면 작은 달력이 뜬다. 첫 날과 마지막 날을 차례로 누르거나, 아래 버튼으로 길이를 정한다
export function RangePicker({ start, end, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(start)
  const [first, setFirst] = useState<string | null>(null)  // 한 쪽만 고른 상태
  const [over, setOver] = useState<string | null>(null)    // 다른 쪽으로 가리키는 날
  const ref = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); setFirst(null); setOver(null) }
  useDismiss(ref, open, close)
  const weekStart = useWeekStart()
  const cells = useMemo(() => monthCells(month), [month, weekStart])

  const toggle = () => {
    if (open) return close()
    setMonth(start)
    setOpen(true)
  }
  const pick = (d: string) => {
    if (!first) return setFirst(d)
    onChange(first < d ? first : d, first < d ? d : first)
    close()
  }
  const other = over ?? first
  const [from, to] = first ? (first < other! ? [first, other!] : [other!, first]) : [start, end]
  const length = daysBetween(start, end) + 1

  return (
    <div className="cal-range" ref={ref}>
      <button className={`cal-bar-btn cal-bar-text${open ? ' active' : ''}`} onClick={toggle} aria-expanded={open} title={L.range.title}>
        {L.date.span(day(start), day(end))}
      </button>
      {open && (
        <div className="cal-range-pop" role="dialog" aria-label={L.range.title}>
          <div className="cal-mini-head">
            <span className="cal-mini-title">{L.date.monthTitle(Number(month.slice(0, 4)), Number(month.slice(5, 7)))}</span>
            <button className="cal-mini-nav" onClick={() => setMonth(shiftMonth(month, -1))} aria-label={L.cal.prevMonth}><Icon name="left" size={14} /></button>
            <button className="cal-mini-nav" onClick={() => setMonth(shiftMonth(month, 1))} aria-label={L.cal.nextMonth}><Icon name="right" size={14} /></button>
          </div>
          <div className="cal-mini-grid" onPointerLeave={() => setOver(null)}>
            {weekdayHeads(weekStart).map(w => <span key={w.dow} className="cal-mini-dow">{w.label}</span>)}
            {cells.map(d => (
              <button
                key={d}
                className={`cal-range-day${d.slice(0, 7) !== month.slice(0, 7) ? ' other' : ''}${d >= from && d <= to ? ' in' : ''}${d === from ? ' from' : ''}${d === to ? ' to' : ''}`}
                onClick={() => pick(d)}
                onPointerEnter={() => setOver(d)}
                onFocus={() => setOver(d)}
                aria-label={formatShortDate(d)}
                aria-pressed={d >= from && d <= to}
              >{Number(d.slice(8))}</button>
            ))}
          </div>
          <div className="cal-range-foot">
            {first
              ? <span className="cal-range-hint">{L.range.pickEnd}</span>
              : PRESETS.map(n => (
                <button key={n} className={`cal-range-preset${n === length ? ' active' : ''}`} onClick={() => { onChange(start, addDays(start, n - 1)); close() }}>{L.range.preset(n)}</button>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}
