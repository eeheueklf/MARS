import { useEffect, useRef, useState } from 'react'
import { ActivityType, ACTIVITIES } from '../types/planner'
import { Settings, DEFAULT_SETTINGS } from '../types/settings'

type LabelMap = Record<ActivityType, string>

function resolveLabels(overrides: Partial<Record<ActivityType, string>> | undefined): LabelMap {
  const out = {} as LabelMap
  for (const a of ACTIVITIES) {
    const v = overrides?.[a.id]?.trim()
    out[a.id] = v && v.length > 0 ? v : a.label
  }
  return out
}

export function useActivityLabels() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const settingsRef = useRef(settings)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    window.api.loadSettings().then((s: unknown) => {
      if (s && typeof s === 'object') {
        const merged = { ...DEFAULT_SETTINGS, ...(s as Settings) }
        setSettings(merged)
        settingsRef.current = merged
      }
    })
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  const labels = resolveLabels(settings.activityLabels)
  const overrides = settings.activityLabels ?? {}

  const scheduleSave = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(async () => {
      // 다른 설정(바탕화면 달력 등)을 옛 값으로 덮어쓰지 않도록 최신 설정에 라벨만 합친다
      const latest = (await window.api.loadSettings()) as Settings | null
      window.api.saveSettings({
        ...DEFAULT_SETTINGS,
        ...latest,
        activityLabels: settingsRef.current.activityLabels,
      })
    }, 300)
  }

  const setLabel = (id: ActivityType, text: string) => {
    const nextOverrides: Partial<Record<ActivityType, string>> = { ...settingsRef.current.activityLabels }
    if (text.trim() === '') {
      delete nextOverrides[id]
    } else {
      nextOverrides[id] = text
    }
    const next: Settings = { ...settingsRef.current, activityLabels: nextOverrides }
    settingsRef.current = next
    setSettings(next)
    scheduleSave()
  }

  return { labels, overrides, setLabel }
}
