import { useSyncExternalStore } from 'react'
import { getWeekStartDay, subscribeWeekStart, WeekStartDay } from '../utils/date'

// 한 주 시작 요일 — 설정에서 바꾸면 이 값을 쓰는 화면이 다시 그려진다
export function useWeekStart(): WeekStartDay {
  return useSyncExternalStore(subscribeWeekStart, getWeekStartDay)
}
