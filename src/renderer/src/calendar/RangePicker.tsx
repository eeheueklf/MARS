import { useRef, useState } from 'react'
import { L } from '../i18n'
import { useDismiss } from '../hooks/useDismiss'
import { addDays, daysBetween } from '../utils/date'
import { MonthPick } from './MonthPick'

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
          <MonthPick month={month} onMonth={setMonth} from={from} to={to} onPick={pick} onOver={setOver} />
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
