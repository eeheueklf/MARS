import { ActivityType } from './planner'

export interface Period {
  id: string
  start: string  // 'HH:MM'
  end: string    // 'HH:MM'
}

export interface Settings {
  periods: Period[]
  activityLabels?: Partial<Record<ActivityType, string>>
  deskcal?: {
    enabled: boolean
    bg?: DeskcalBg
    bgOpacity?: number  // 0 ~ 0.9
    scale?: number      // 작업영역 높이 대비 0.5 ~ 1
  }
}

export type DeskcalBg = 'black' | 'white'

export const DESKCAL_DEFAULT_BG: DeskcalBg = 'black'
export const DESKCAL_DEFAULT_BG_OPACITY = 0.35
export const DESKCAL_MAX_BG_OPACITY = 0.9

// 달력 크기 — main/deskCalWindow.ts 의 BASE/MIN/MAX_SCALE 과 맞출 것
export const DESKCAL_DEFAULT_SCALE = 0.85
export const DESKCAL_MIN_SCALE = 0.5
export const DESKCAL_MAX_SCALE = 1

export const DEFAULT_SETTINGS: Settings = {
  periods: [
    { id: 'B1', start: '07:00', end: '09:00' },
    { id: 'A1', start: '09:00', end: '10:00' },
    { id: 'A2', start: '10:00', end: '11:00' },
    { id: 'A3', start: '11:00', end: '12:00' },
    { id: 'B2', start: '12:00', end: '13:00' },
    { id: 'P1', start: '13:00', end: '14:00' },
    { id: 'P2', start: '14:00', end: '15:00' },
    { id: 'P3', start: '15:00', end: '16:00' },
    { id: 'P4', start: '16:00', end: '17:00' },
    { id: 'B3', start: '17:00', end: '23:00' },
  ]
}
