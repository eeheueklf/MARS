import { ActivityType } from './planner'

export interface Period {
  id: string
  start: string  // 'HH:MM'
  end: string    // 'HH:MM'
}

export interface Settings {
  periods: Period[]
  activityLabels?: Partial<Record<ActivityType, string>>
  defaultPlan?: Record<string, ActivityType>
  deskcal?: {
    enabled: boolean
  }
}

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
