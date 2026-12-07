import { useState, useEffect } from 'react'
import { ActivityType, DayBlocks, PlannerData } from '../types/planner'
import { todayStr } from '../utils/date'
import { queuePush, pullData } from '../lib/firestoreSync'
import { auth } from '../lib/firebase'

const mergePlanner = (cloud: PlannerData, local: PlannerData): PlannerData => ({ ...cloud, ...local })

const todayKey = () => todayStr()

export function usePlanner(date?: string) {
  const [data, setData] = useState<PlannerData>({})

  useEffect(() => {
    window.api.loadPlanner().then(async (local: unknown) => {
      const localData = (local as PlannerData) ?? {}
      const data = await pullData('planner', localData, mergePlanner)
      setData(data)
      if (auth.currentUser) window.api.savePlanner(data)
    })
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
    queuePush('planner', updated)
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
    queuePush('planner', updated)
  }

  return { dayBlocks, setBlock, setMemo, data }
}
