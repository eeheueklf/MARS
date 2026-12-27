import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../i18n'
import { Icon } from './Icon'
import { useDismiss } from '../hooks/useDismiss'
import { useWeekStart } from '../hooks/useSettings'
import { makeRepeat, nextRepeatDay, weekdaysOf } from '../hooks/todoOps'
import type { TodoRepeat } from '../types/todo'
import { formatShortDate } from '../utils/date'
import { EVERY, type Every } from '../../../shared/repeat'
import { MonthPick } from '../calendar/MonthPick'
import { weekdayHeads } from '../calendar/model'

const GAP = 6

interface FieldsProps {
  rule?: TodoRepeat
  today: string
  optional?: boolean    // '반복 안 함'을 고를 수 있나 (이미 만든 반복은 지워서 멈춘다)
  onChange: (rule: TodoRepeat | undefined) => void
}

interface PopProps extends FieldsProps {
  opener: HTMLElement   // 이 칸을 연 버튼 — 그 위나 아래에 뜬다
  onAll?: () => void    // '모든 반복 보기'
  onClose: () => void
}

// 할 일의 반복 고르기 — 사이드바의 버튼에서 띄운 칸
export function RepeatPop({ opener, onAll, onClose, ...fields }: PopProps) {
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, true, onClose, opener)

  // 사이드바가 스크롤되는 칸이라 밖에 띄운다. 달력을 펼치면 높이가 달라지니 그때마다 다시 잰다
  useLayoutEffect(() => {
    const el = ref.current!
    const place = () => {
      const at = opener.getBoundingClientRect()
      const h = el.offsetHeight
      const below = at.bottom + GAP
      el.style.top = `${Math.max(GAP, below + h <= innerHeight - GAP ? below : Math.min(at.top - GAP - h, innerHeight - GAP - h))}px`
    }
    place()
    const ob = new ResizeObserver(place)
    ob.observe(el)
    return () => ob.disconnect()
  }, [opener])

  return createPortal(
    <div ref={ref} className="todo-repeat-pop" role="dialog" aria-label={L.todo.repeat}>
      <RepeatFields {...fields} />
      {onAll && <button className="todo-repeat-all" onClick={onAll}>{L.repeat.showAll}<Icon name="right" size={14} /></button>}
    </div>,
    document.body,
  )
}

// 주기, 요일, 시작하는 날과 끝나는 날
export function RepeatFields({ rule, today, optional, onChange }: FieldsProps) {
  const weekStart = useWeekStart()
  const [picking, setPicking] = useState<'from' | 'until' | null>(null)  // 달력을 펼친 줄
  const [month, setMonth] = useState(today)

  const pick = (every: Every) => {
    if (every === rule?.every) return
    setPicking(null)
    onChange(makeRepeat(every, today, { until: rule?.until }))
  }
  const days = rule ? weekdaysOf(rule) : []
  const toggleDay = (dow: number) => {
    const next = days.includes(dow) ? days.filter(d => d !== dow) : [...days, dow]
    if (next.length) onChange(makeRepeat('week', today, { days: next, until: rule?.until }))
  }
  const open = (which: 'from' | 'until') => {
    setMonth((which === 'from' ? rule?.from : rule?.until) ?? today)
    setPicking(picking === which ? null : which)
  }
  const next = rule && nextRepeatDay(rule, today)
  const dayName = (d: string) => d === today ? L.common.today : formatShortDate(d)
  const choice = (label: string, active: boolean, onClick: () => void) => (
    <button key={label} className={`cal-range-preset${active ? ' active' : ''}`} aria-pressed={active} onClick={onClick}>{label}</button>
  )
  const dateRow = (which: 'from' | 'until', label: string, value: string) => (
    <div className="cal-repeat-until">
      <span>{label}</span>
      <button className={`cal-range-preset${picking === which ? ' active' : ''}`} aria-expanded={picking === which} onClick={() => open(which)}>{value}</button>
    </div>
  )

  return (
    <div className="todo-repeat-fields">
      <div className={`cal-repeat-choices${optional ? '' : ' plain'}`}>
        {optional && choice(L.repeat.none, !rule, () => onChange(undefined))}
        {EVERY.map(e => choice(L.repeat.every[e], rule?.every === e, () => pick(e)))}
      </div>
      {rule?.every === 'week' && (
        <div className="cal-repeat-days" role="group" aria-label={L.repeat.days}>
          {weekdayHeads(weekStart).map(w => (
            <button key={w.dow} className={days.includes(w.dow) ? 'active' : ''} aria-pressed={days.includes(w.dow)} aria-label={L.date.weekdayLong(w.dow)} onClick={() => toggleDay(w.dow)}>{w.label}</button>
          ))}
        </div>
      )}
      {rule && <>
        {/* 나머지 주기는 오늘이나 고른 요일부터면 된다 */}
        {(rule.every === 'biweek' || rule.every === 'month' || rule.every === 'year') && dateRow('from', L.repeat.from, dayName(rule.from))}
        {picking === 'from' && (
          <MonthPick month={month} onMonth={setMonth} from={rule.from} to={rule.from} min={today} onPick={from => {
            setPicking(null)
            onChange(makeRepeat(rule.every, from, { until: rule.until }))
          }} />
        )}
        {dateRow('until', L.repeat.until, rule.until ? formatShortDate(rule.until) : L.repeat.forever)}
        {picking === 'until' && <>
          <MonthPick month={month} onMonth={setMonth} from={rule.until} to={rule.until} min={rule.from > today ? rule.from : today} onPick={until => {
            setPicking(null)
            onChange({ ...rule, until })
          }} />
          {rule.until && (
            <div className="cal-range-foot">
              {choice(L.repeat.noUntil, false, () => {
                const { until: _, ...endless } = rule
                setPicking(null)
                onChange(endless)
              })}
            </div>
          )}
        </>}
        {next && <div className="todo-repeat-next">{L.repeat.startsOn(next === today ? null : formatShortDate(next))}</div>}
      </>}
    </div>
  )
}
