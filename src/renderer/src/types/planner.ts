export type ActivityType = 'study' | 'exercise' | 'meal' | 'coding' | 'gaming'

export interface Activity {
  id: ActivityType
  label: string
  color: string
}

export const ACTIVITIES: Activity[] = [
  { id: 'study',    label: '공부', color: '#BCADCD' },
  { id: 'exercise', label: '운동', color: '#F7A3A7' },
  { id: 'meal',     label: '식사', color: '#E7B5BF' },
  { id: 'coding',   label: '코딩', color: '#BBC9E2' },
  { id: 'gaming',   label: '게임', color: '#CAE0B8' },
]


export interface DayBlocks {
  actual: Record<string, ActivityType>
  memos?: Record<string, string>
}

export type PlannerData = Record<string, DayBlocks>
