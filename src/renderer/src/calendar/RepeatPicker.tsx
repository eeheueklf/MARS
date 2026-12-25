import { useRef, useState } from 'react'
import { L } from '../i18n'
import { useDismiss } from '../hooks/useDismiss'
import { EVERY, type Every } from '../../../shared/repeat'
import type { Todo } from '../types/todo'
import { MonthPick } from './MonthPick'
import { lastDayOf } from './model'

interface Props {
  item: Todo   // 고른 일정 (반복이면 그 회차)
  onEvery: (every: Every | undefined) => void
  onUntil: (until: string | undefined) => void
}

// 반복 고르기 — 막대의 버튼을 누르면 주기와 끝나는 날을 고르는 칸이 뜬다. 주기를 골라도 열어 두어 끝나는 날을 이어 고를 수 있다
export function RepeatPicker({ item, onEvery, onUntil }: Props) {
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(item.date!)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))

  const toggle = () => {
    setMonth(item.until ?? item.date!)
    setOpen(!open)
  }
  const pick = (every: Every | undefined) => {
    onEvery(every)
    if (!every) setOpen(false)
  }
  // 여러 날 일정은 날마다 되풀이하면 저희끼리 겹친다
  const choices = lastDayOf(item) === item.date ? EVERY : EVERY.filter(e => (e !== 'day' && e !== 'weekday') || e === item.every)
  const choice = (every: Every | undefined, label: string) => (
    <button key={label} className={`cal-range-preset${item.every === every ? ' active' : ''}`} aria-pressed={item.every === every} onClick={() => pick(every)}>{label}</button>
  )

  return (
    <div className="cal-range cal-repeat" ref={ref}>
      <button className={`cal-bar-btn cal-bar-text${item.every || open ? ' active' : ''}`} onClick={toggle} aria-expanded={open} title={L.repeat.title}>
        {item.every ? L.repeat.every[item.every] : L.repeat.none}
      </button>
      {open && (
        <div className="cal-range-pop" role="dialog" aria-label={L.repeat.title}>
          <div className="cal-repeat-choices">
            {choice(undefined, L.repeat.none)}
            {choices.map(e => choice(e, L.repeat.every[e]))}
          </div>
          {item.every && <>
            <div className="cal-repeat-until">
              <span>{L.repeat.until}</span>
              <button className={`cal-range-preset${item.until ? '' : ' active'}`} aria-pressed={!item.until} onClick={() => onUntil(undefined)}>{L.repeat.forever}</button>
            </div>
            <MonthPick month={month} onMonth={setMonth} from={item.until} to={item.until} min={item.date} onPick={onUntil} />
          </>}
        </div>
      )}
    </div>
  )
}
