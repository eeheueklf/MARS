import { useStored } from './useRecords'
import { ActivityType, DayBlocks, PlannerData } from '../types/planner'

// 플래너 — 날짜별로 10분 칸에 칠한 활동과 시간별 메모
export function usePlanner(date: string) {
  const [data, save] = useStored<PlannerData>(window.api.loadPlanner, window.api.savePlanner, {})

  const dayBlocks: DayBlocks = data[date] ?? { actual: {}, memos: {} }
  const saveDay = (day: DayBlocks) => save({ ...data, [date]: day })

  const setBlock = (time: string, activity: ActivityType | null) => {
    const actual = { ...dayBlocks.actual }
    if (activity === null) delete actual[time]
    else actual[time] = activity
    saveDay({ ...dayBlocks, actual })
  }

  const setMemo = (hour: number, text: string) => {
    const key = String(hour).padStart(2, '0')
    const memos = { ...dayBlocks.memos }
    if (text.trim() === '') delete memos[key]
    else memos[key] = text
    saveDay({ ...dayBlocks, memos })
  }

  return { data, dayBlocks, setBlock, setMemo }
}
