import { ComponentProps, useLayoutEffect, useRef } from 'react'
import { addDays, getCurrentMinutes } from '../utils/date'
import { TimeGrid, minToPx } from './TimeGrid'

const AROUND = 2  // 기준일 앞뒤로 같이 그려 두는 날 수

type Props = Omit<ComponentProps<typeof TimeGrid>, 'days' | 'embedded'> & {
  anchor: string
  onAnchor: (day: string) => void
}

// 일 보기 — 하루짜리 시간표를 날짜순으로 세로로 이어 붙여 끝없이 스크롤한다.
// 화면 맨 위에 걸린 날이 기준일이 되고, 기준일이 바뀌면 그려 둔 날들도 하루씩 밀린다.
export function DayStream({ anchor, onAnchor, ...grid }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  // 스크롤로 기준일을 바꿀 때 — 새 기준일 구역 꼭대기에서 얼마나 내려와 있었는지
  const keep = useRef<{ day: string; offset: number } | null>(null)
  const days = Array.from({ length: AROUND * 2 + 1 }, (_, i) => addDays(anchor, i - AROUND))

  const section = (day: string) => ref.current?.querySelector<HTMLElement>(`[data-stream-day="${day}"]`)

  // 그려 둔 날들이 밀리면 위쪽 높이가 달라지므로 스크롤 위치를 다시 맞춘다.
  // 스크롤로 넘어온 것이면 보던 자리 그대로, 그 밖(T·화살표·미니 달력)에는 현재 시각이 위쪽 1/3 쯤 오게.
  useLayoutEffect(() => {
    const el = ref.current
    const sec = section(anchor)
    if (!el || !sec) return
    const kept = keep.current
    keep.current = null
    if (kept?.day === anchor) {
      el.scrollTop = sec.offsetTop + kept.offset
      return
    }
    const grid = sec.querySelector<HTMLElement>('.cal-grid')
    const gridTop = grid ? grid.getBoundingClientRect().top - sec.getBoundingClientRect().top : 0
    el.scrollTop = sec.offsetTop + Math.max(0, gridTop + minToPx(getCurrentMinutes()) - el.clientHeight / 3)
  }, [anchor])

  const onScroll = () => {
    const el = ref.current
    if (!el) return
    for (const d of days) {
      const sec = section(d)
      // 화면 맨 위에 걸린 날 = 아래쪽 끝이 아직 화면 위로 넘어가지 않은 첫 구역
      if (!sec || el.scrollTop >= sec.offsetTop + sec.offsetHeight) continue
      if (d !== anchor) {
        keep.current = { day: d, offset: el.scrollTop - sec.offsetTop }
        onAnchor(d)
      }
      return
    }
  }

  return (
    <div className="cal-stream" ref={ref} onScroll={onScroll}>
      {days.map(d => (
        <div key={d} data-stream-day={d}>
          <TimeGrid {...grid} days={[d]} embedded />
        </div>
      ))}
    </div>
  )
}
