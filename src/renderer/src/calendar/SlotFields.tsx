import { L } from '../i18n'
import { useWeekStart } from '../hooks/useSettings'
import type { Slot } from './goalEvents'
import { repeatLabel, weekdayHeads } from './model'

interface Props {
  slot: Slot | null
  pick: 'many' | 'one' | 'none'   // 요일을 여럿, 하나만, 고르지 않는다(날을 정한 목표)
  onChange: (slot: Slot | null) => void
}

// 달력에 넣을 요일과 시각 — 목표 쪽지와 주간 점검이 같이 쓴다. 시각을 비우면 종일
export function SlotFields({ slot, pick, onChange }: Props) {
  const weekStart = useWeekStart()
  const days = slot?.days ?? []
  const toggle = (dow: number) => onChange({
    ...slot, days: pick === 'one' ? [dow] : days.includes(dow) ? days.filter(d => d !== dow) : [...days, dow],
  })
  return (
    <div className="rm-slot">
      {pick !== 'none' && (
        <div className="rm-slot-days" role="group" aria-label={L.roadmap.weekday}>
          {weekdayHeads(weekStart).map(w => (
            <button key={w.dow} aria-pressed={days.includes(w.dow)} aria-label={L.date.weekdayLong(w.dow)} onClick={() => toggle(w.dow)}>{w.label}</button>
          ))}
        </div>
      )}
      <div>
        <input type="time" aria-label={L.common.time} value={slot?.start ?? ''} onChange={e => onChange({ days, start: e.target.value || undefined })} />
        <span>{!slot?.start && L.common.allDay}</span>
        {slot && <button onClick={() => onChange(null)}>{L.roadmap.takeOut}</button>}
      </div>
    </div>
  )
}

// '매주 목·토 19:00'
export const slotLabel = ({ days, start }: Slot): string =>
  [days.length ? repeatLabel('week', days) : '', start].filter(Boolean).join(' ')
