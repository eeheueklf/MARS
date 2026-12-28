import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { useDismiss } from '../hooks/useDismiss'
import { VIEW_ONLY } from '../hooks/useRecords'
import type { Roadmap } from '../types/goal'
import { MonthPick } from './MonthPick'
import { beginOf, startRange } from './roadmap'

// 로드맵의 시작일 — 누르면 작은 달력이 뜨고, 고른 날부터 주차를 센다
export function StartDay({ map, onPick }: { map: Roadmap; onPick: (day: string) => void }) {
  const begin = beginOf(map)
  const [month, setMonth] = useState<string | null>(null)  // 달력이 보이는 달 (닫혀 있으면 null)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, !!month, () => setMonth(null))
  useEffect(() => { if (month) ref.current!.querySelector('.cal-range-pop')!.scrollIntoView({ block: 'nearest' }) }, [!month])
  const { min, max } = startRange(map)
  return (
    <div ref={ref} className="rm-start">
      <button className="rm-span" disabled={VIEW_ONLY} aria-expanded={!!month} onClick={() => setMonth(month ? null : begin)}>
        {L.roadmap.startDay(new Date(begin + 'T00:00:00'))}
      </button>
      {month && (
        <div className="cal-range-pop" role="dialog" aria-label={L.roadmap.pickStart}>
          <MonthPick month={month} onMonth={setMonth} from={begin} to={begin} min={min} max={max} onPick={day => {
            setMonth(null)
            if (day !== begin) onPick(day)
          }} />
          {map.goals.some(g => g.log?.length) || map.notes?.length ? <p className="cal-range-hint">{L.roadmap.startLimit}</p> : null}
        </div>
      )}
    </div>
  )
}
