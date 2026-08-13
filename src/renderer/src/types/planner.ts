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

// 기본 계획 (미리 연하게 채워짐)
// - 식사: 8, 12, 18시 (한 시간 전체)
// - 공부: 10, 11, 13, 14, 15, 16, 17시 (각 :00~:40, 50분씩)
export const DEFAULT_PLAN: Record<string, ActivityType> = (() => {
  const map: Record<string, ActivityType> = {}
  const key = (h: number, m: number) =>
    `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`

  const mealHours = [8, 12, 18]
  for (const h of mealHours) {
    for (const m of [0, 10, 20, 30, 40, 50]) {
      map[key(h, m)] = 'meal'
    }
  }

  const studyHours = [10, 11, 13, 14, 15, 16, 17]
  for (const h of studyHours) {
    for (const m of [0, 10, 20, 30, 40]) {
      map[key(h, m)] = 'study'
    }
  }

  return map
})()

export interface DayBlocks {
  actual: Record<string, ActivityType>
  memos?: Record<string, string>
}

export type PlannerData = Record<string, DayBlocks>
