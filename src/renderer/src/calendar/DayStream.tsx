import { ComponentProps, ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { addDays, getCurrentMinutes } from '../utils/date'
import { Drag, TimeGrid, minToPx } from './TimeGrid'
import { JournalView } from '../components/JournalView'
import { Journal } from '../types/journal'

const AROUND = 2  // 기준일 앞뒤로 같이 그려 두는 날 수

type Props = Omit<ComponentProps<typeof TimeGrid>, 'days' | 'part' | 'dragState'> & {
  anchor: string
  onAnchor: (day: string) => void
  journals: Journal[]
  onSaveJournal: (journal: Journal) => void
  aside?: ReactNode  // 일기 위에 얹는 것 — 선택한 코딩 작업 제안의 상세
}

// 일 보기 — 하루짜리 시간표를 날짜순으로 세로로 이어 붙여 끝없이 스크롤한다.
// 화면 맨 위에 걸린 날이 기준일이 되고, 기준일이 바뀌면 그려 둔 날들도 하루씩 밀린다.
// 날짜와 종일 줄은 스크롤 밖 위쪽에 고정해 두고 기준일 것을 보여 준다.
// 하루짜리 시간표는 폭을 제한하고, 남는 오른쪽에는 기준일의 일기를 둔다 (제안을 고르면 그 상세가 일기 위에).
export function DayStream({ anchor, onAnchor, journals, onSaveJournal, aside, ...grid }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  // 스크롤로 기준일을 바꿀 때 — 새 기준일 구역 꼭대기에서 얼마나 내려와 있었는지
  const keep = useRef<{ day: string; offset: number } | null>(null)
  // 끌기 상태는 쌓아 둔 날들이 같이 쓴다 — 블록을 자정 너머로 끌면 이웃한 날에 이어 그려진다
  const dragState = useState<Drag | null>(null)
  // 날마다 같은 배열을 넘겨야 시간표가 끄는 동안 날짜별 배치를 다시 계산하지 않는다
  const days = useMemo(() => Array.from({ length: AROUND * 2 + 1 }, (_, i) => addDays(anchor, i - AROUND)), [anchor])
  const each = useMemo(() => days.map(d => [d]), [days])
  const top = useMemo(() => [anchor], [anchor])

  const section = (day: string) => ref.current?.querySelector<HTMLElement>(`[data-stream-day="${day}"]`)

  // 그려 둔 날들이 밀리면 위쪽 높이가 달라지므로 스크롤 위치를 다시 맞춘다.
  // 스크롤로 넘어온 것이면 보던 자리 그대로, 그 밖(T·화살표·미니 달력)에는 현재 시각이 위쪽 1/3 쯤 오게.
  useLayoutEffect(() => {
    const el = ref.current
    const sec = section(anchor)
    if (!el || !sec) return
    const kept = keep.current
    keep.current = null
    // offsetTop 은 정수로 반올림돼 화면 배율에 따라 1px 쯤 어긋나므로 실제 위치로 잰다
    const secTop = el.scrollTop + sec.getBoundingClientRect().top - el.getBoundingClientRect().top
    el.scrollTop = secTop + (kept?.day === anchor
      ? kept.offset
      : Math.max(0, minToPx(getCurrentMinutes()) - el.clientHeight / 3))
  }, [anchor])

  const onScroll = () => {
    const el = ref.current
    if (!el) return
    const top = el.getBoundingClientRect().top
    for (const d of days) {
      const rect = section(d)?.getBoundingClientRect()
      // 화면 맨 위에 걸린 날 = 아래쪽 끝이 아직 화면 위로 넘어가지 않은 첫 구역.
      // 새벽에는 그 날 꼭대기에 딱 맞춰 서므로, 1px 이하로 걸친 앞 날은 넘어간 것으로 친다.
      if (!rect || rect.bottom <= top + 1) continue
      if (d !== anchor) {
        keep.current = { day: d, offset: top - rect.top }
        onAnchor(d)
      }
      return
    }
  }

  return (
    <div className="cal-daystream">
      <div className="cal-daystream-grid">
        <TimeGrid {...grid} days={top} part="top" />
        <div className="cal-stream" ref={ref} onScroll={onScroll}>
          {days.map((d, i) => (
            <div key={d} data-stream-day={d}>
              <TimeGrid {...grid} days={each[i]} part="body" dragState={dragState} />
            </div>
          ))}
        </div>
      </div>
      <div className="cal-daystream-journal">
        {aside}
        <JournalView date={anchor} journals={journals} allTodos={grid.todos} onSave={onSaveJournal} />
      </div>
    </div>
  )
}
