import { useEffect, useRef, useState } from 'react'
import {
  Settings,
  DeskcalBg,
  DESKCAL_DEFAULT_BG,
  DESKCAL_DEFAULT_BG_OPACITY,
  DESKCAL_DEFAULT_SCALE,
} from '../types/settings'

type DeskcalSettings = NonNullable<Settings['deskcal']>

async function saveDeskcal(patch: Partial<DeskcalSettings>) {
  const current = (await window.api.loadSettings()) as Settings | null
  const merged: Settings = {
    ...(current ?? ({} as Settings)),
    periods: current?.periods ?? [],
    deskcal: {
      enabled: current?.deskcal?.enabled ?? false,
      ...current?.deskcal,
      ...patch,
    },
  }
  await window.api.saveSettings(merged)
}

export function useDeskcal() {
  const [enabled, setEnabled] = useState(false)
  const [bg, setBgState] = useState<DeskcalBg>(DESKCAL_DEFAULT_BG)
  const [bgOpacity, setBgOpacityState] = useState(DESKCAL_DEFAULT_BG_OPACITY)
  const [scale, setScaleState] = useState(DESKCAL_DEFAULT_SCALE)
  const [loaded, setLoaded] = useState(false)
  const sliderTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingPatch = useRef<Partial<DeskcalSettings> | null>(null)

  const flushPending = () => {
    if (sliderTimer.current) clearTimeout(sliderTimer.current)
    sliderTimer.current = null
    if (!pendingPatch.current) return
    const patch = pendingPatch.current
    pendingPatch.current = null
    saveDeskcal(patch)
  }

  // 슬라이더 드래그 중 저장이 몰리지 않게 디바운스
  const queueSave = (patch: Partial<DeskcalSettings>) => {
    pendingPatch.current = { ...pendingPatch.current, ...patch }
    if (sliderTimer.current) clearTimeout(sliderTimer.current)
    sliderTimer.current = setTimeout(flushPending, 200)
  }

  useEffect(() => {
    let alive = true
    Promise.all([
      window.api.loadSettings(),
      window.api.deskcalIsOpen(),
    ]).then(([s, open]) => {
      if (!alive) return
      const deskcal = (s as Settings | null)?.deskcal
      setEnabled((deskcal?.enabled ?? false) || open)
      setBgState(deskcal?.bg ?? DESKCAL_DEFAULT_BG)
      setBgOpacityState(deskcal?.bgOpacity ?? DESKCAL_DEFAULT_BG_OPACITY)
      setScaleState(deskcal?.scale ?? DESKCAL_DEFAULT_SCALE)
      setLoaded(true)
    })
    return () => {
      alive = false
      flushPending()
    }
  }, [])

  const toggle = async (next: boolean) => {
    setEnabled(next)
    await saveDeskcal({ enabled: next })
    if (next) await window.api.deskcalOpen()
    else await window.api.deskcalClose()
  }

  const setBg = (next: DeskcalBg) => {
    setBgState(next)
    saveDeskcal({ bg: next })
  }

  const setBgOpacity = (next: number) => {
    setBgOpacityState(next)
    queueSave({ bgOpacity: next })
  }

  const setScale = (next: number) => {
    setScaleState(next)
    queueSave({ scale: next })
  }

  return { enabled, loaded, toggle, bg, setBg, bgOpacity, setBgOpacity, scale, setScale }
}
