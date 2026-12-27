import { useEffect, useRef } from 'react'
import { L } from '../i18n'
import { useWeekStart } from '../hooks/useSettings'
import { formatMinutes, parseTime } from '../utils/date'
import type { Slot } from './goalEvents'
import { DAY_MINUTES, repeatLabel, stepTime, weekdayHeads } from './model'
import { TimeField } from './TimeFields'

interface Props {
  slot: Slot | null
  pick: 'many' | 'one' | 'none'   // 요일을 여럿, 하나만, 고르지 않는다(날을 정한 목표)
  onChange: (slot: Slot | null) => void
}

const FIRST = 9 * 60  // 종일을 풀면 처음 넣는 시각 — 도구 막대와 같다

// 달력에 넣을 요일과 시각 — 목표 쪽지와 주간 점검이 같이 쓴다. 시각을 정하지 않으면 종일
export function SlotFields({ slot, pick, onChange }: Props) {
  const weekStart = useWeekStart()
  const ref = useRef<HTMLDivElement>(null)
  const days = slot?.days ?? []
  const at = slot?.start ? parseTime(slot.start) : null
  const toggle = (dow: number) => onChange({
    ...slot, days: pick === 'one' ? [dow] : days.includes(dow) ? days.filter(d => d !== dow) : [...days, dow],
  })
  const setTime = (m: number) => { if (m < DAY_MINUTES) onChange({ days, start: formatMinutes(m) }) }
  // 이 칸을 품은 쪽지는 바깥을 누르면 blur 가 오기 전에 저장하고 사라진다 — 적던 시각을 그보다 먼저 넣는다
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const input = document.activeElement
      if (input instanceof HTMLInputElement && input !== e.target && ref.current!.contains(input)) input.blur()
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [])
  return (
    <div ref={ref} className="rm-slot">
      {pick !== 'none' && (
        <div className="cal-repeat-days" role="group" aria-label={L.roadmap.weekday}>
          {weekdayHeads(weekStart).map(w => (
            <button key={w.dow} className={days.includes(w.dow) ? 'active' : ''} aria-pressed={days.includes(w.dow)} aria-label={L.date.weekdayLong(w.dow)} onClick={() => toggle(w.dow)}>{w.label}</button>
          ))}
        </div>
      )}
      <div className="rm-slot-time">
        <TimeField label={L.common.time} minutes={at} onSet={setTime} onStep={dir => setTime(at === null ? FIRST : Math.min(DAY_MINUTES - 5, stepTime(at, dir)))} />
        <button className={`cal-range-preset${at === null ? ' active' : ''}`} aria-pressed={at === null} onClick={() => at === null ? setTime(FIRST) : onChange({ days })}>{L.common.allDay}</button>
        {slot && <button className="cal-range-preset rm-push" onClick={() => onChange(null)}>{L.roadmap.takeOut}</button>}
      </div>
    </div>
  )
}

// '매주 목·토 19:00'
export const slotLabel = ({ days, start }: Slot): string =>
  [days.length ? repeatLabel('week', days) : '', start].filter(Boolean).join(' ')
