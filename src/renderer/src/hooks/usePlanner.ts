import { useState, useEffect } from 'react'
import { ActivityType, DayBlocks, PlannerData } from '../types/planner'
import { todayStr } from '../utils/date'

const todayKey = () => todayStr()

export function usePlanner(date?: string) {
  const [data, setData] = useState<PlannerData>({})

  useEffect(() => {
    window.api.loadPlanner().then((d: unknown) => setData((d as PlannerData) ?? {}))
  }, [])

  const targetDate = date ?? todayKey()
  const dayBlocks: DayBlocks = data[targetDate] ?? { actual: {}, memos: {} }

  const setBlock = (time: string, activity: ActivityType | null) => {
    const updatedDay: DayBlocks = {
      actual: { ...dayBlocks.actual },
      memos: { ...(dayBlocks.memos ?? {}) },
    }
    if (activity === null) {
      delete updatedDay.actual[time]
    } else {
      updatedDay.actual[time] = activity
    }
    const updated = { ...data, [targetDate]: updatedDay }
    setData(updated)
    window.api.savePlanner(updated)
  }

  const setMemo = (hour: number, text: string) => {
    const key = String(hour).padStart(2, '0')
    const memos = { ...(dayBlocks.memos ?? {}) }
    if (text.trim() === '') {
      delete memos[key]
    } else {
      memos[key] = text
    }
    const updatedDay: DayBlocks = {
      actual: { ...dayBlocks.actual },
      memos,
    }
    const updated = { ...data, [targetDate]: updatedDay }
    setData(updated)
    window.api.savePlanner(updated)
  }

  return { dayBlocks, setBlock, setMemo, data }
}
