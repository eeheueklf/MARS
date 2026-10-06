import { useEffect, useState } from 'react'
import { Settings } from '../types/settings'

export function useDeskcal() {
  const [enabled, setEnabled] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([
      window.api.loadSettings(),
      window.api.deskcalIsOpen(),
    ]).then(([s, open]) => {
      if (!alive) return
      const stored = (s as Settings | null)?.deskcal?.enabled ?? false
      setEnabled(stored || open)
      setLoaded(true)
    })
    return () => { alive = false }
  }, [])

  const toggle = async (next: boolean) => {
    setEnabled(next)
    const current = (await window.api.loadSettings()) as Settings | null
    const merged: Settings = {
      ...(current ?? ({} as Settings)),
      periods: current?.periods ?? [],
      deskcal: { enabled: next },
    }
    await window.api.saveSettings(merged)
    if (next) await window.api.deskcalOpen()
    else await window.api.deskcalClose()
  }

  return { enabled, loaded, toggle }
}
