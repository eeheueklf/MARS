import { ComponentProps, ReactNode } from 'react'
import { TimeGrid } from './TimeGrid'
import { JournalView } from '../components/JournalView'
import { Journal } from '../types/journal'

type Props = ComponentProps<typeof TimeGrid> & {
  pickedDay: string
  journals: Journal[] | null
  onSaveJournal: (journal: Journal) => boolean
  aside?: ReactNode  // 일기 위에 얹는 것 — 선택한 코딩 작업 제안의 상세, 확정한 블록의 '작업'
}

// 2일 보기 — 왼쪽에 시간표, 오른쪽에 고른 날의 일기 (제안을 고르면 그 상세가 일기 위에).
// 본문이 좁으면 고른 날 한 칸만 넘어온다 (CalendarApp 의 days)
export function TwoDayView({ journals, onSaveJournal, aside, ...grid }: Props) {
  return (
    <div className={`cal-twoday${grid.days.length === 1 ? ' single' : ''}`}>
      <div className="cal-twoday-grid">
        <TimeGrid {...grid} />
      </div>
      <div className="cal-twoday-journal">
        {aside}
        {journals && <JournalView date={grid.pickedDay} journals={journals} onSave={onSaveJournal} />}
      </div>
    </div>
  )
}
