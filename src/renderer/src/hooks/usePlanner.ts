import { useStored } from './useRecords'
import { ActivityType, DayBlocks, PlannerData } from '../types/planner'

const EMPTY_DAY: DayBlocks = { actual: {}, memos: {} }

// 플래너 — 날짜별로 10분 칸에 칠한 활동과 시간별 메모.
// 사이드바의 플래너와 시간표의 '플래너 칠하기'가 같은 기록을 고치므로 CalendarApp 에서 한 번만 부르고 내려 준다
// (따로 부르면 서로의 변경을 모른 채 덮어쓴다)
export function usePlanner() {
  const [data, save] = useStored<PlannerData>(window.api.loadPlanner, window.api.savePlanner, {})

  // 그 날의 최신 값에서 고친다 — 끌어서 칠할 때는 다시 그려지기 전에 여러 칸이 잇달아 온다
  const editDay = (date: string, edit: (day: DayBlocks) => DayBlocks) =>
    save(all => {
      const day = all[date] ?? EMPTY_DAY
      const next = edit(day)
      return next === day ? all : { ...all, [date]: next }
    })

  // 10분 칸들('HH:MM')을 한 활동으로 칠하거나(null 이면) 지운다
  const setBlocks = (date: string, times: string[], activity: ActivityType | null) => editDay(date, day => {
    if (times.every(t => (day.actual[t] ?? null) === activity)) return day  // 바뀔 게 없다
    const actual = { ...day.actual }
    for (const t of times) {
      if (activity === null) delete actual[t]
      else actual[t] = activity
    }
    return { ...day, actual }
  })

  const setMemo = (date: string, hour: number, text: string) => editDay(date, day => {
    const key = String(hour).padStart(2, '0')
    const memos = { ...day.memos }
    if (text.trim() === '') delete memos[key]
    else memos[key] = text
    return { ...day, memos }
  })

  return { data, setBlocks, setMemo }
}

export type Planner = ReturnType<typeof usePlanner>
