import { useStored } from './useRecords'
import { ActivityType, DayBlocks, PlannerData } from '../types/planner'

// 플래너 — 날짜별로 10분 칸에 칠한 활동과 시간별 메모
export function usePlanner(date: string) {
  const [data, save] = useStored<PlannerData>(window.api.loadPlanner, window.api.savePlanner, {})

  const dayBlocks: DayBlocks = data[date] ?? { actual: {}, memos: {} }
  // 그 날의 최신 값에서 고친다 — 끌어서 칠할 때는 다시 그려지기 전에 여러 칸이 잇달아 온다
  const editDay = (edit: (day: DayBlocks) => DayBlocks) =>
    save(all => ({ ...all, [date]: edit(all[date] ?? { actual: {}, memos: {} }) }))

  const setBlock = (time: string, activity: ActivityType | null) => editDay(day => {
    const actual = { ...day.actual }
    if (activity === null) delete actual[time]
    else actual[time] = activity
    return { ...day, actual }
  })

  const setMemo = (hour: number, text: string) => editDay(day => {
    const key = String(hour).padStart(2, '0')
    const memos = { ...day.memos }
    if (text.trim() === '') delete memos[key]
    else memos[key] = text
    return { ...day, memos }
  })

  return { data, dayBlocks, setBlock, setMemo }
}
