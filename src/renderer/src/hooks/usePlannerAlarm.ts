import { useEffect, useRef } from 'react'
import { DEFAULT_PLAN } from '../types/planner'

function timeKey(h: number, m: number) {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function playBell(kind: 'start' | 'end') {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new Ctx()
  const now = ctx.currentTime

  const tones = kind === 'start'
    ? [
        { freq: 660, start: 0.00, duration: 0.7 },
        { freq: 990, start: 0.55, duration: 0.9 },
      ]
    : [
        { freq: 740, start: 0.00, duration: 0.7 },
        { freq: 494, start: 0.55, duration: 1.1 },
      ]

  for (const t of tones) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.value = t.freq
    gain.gain.setValueAtTime(0, now + t.start)
    gain.gain.linearRampToValueAtTime(0.25, now + t.start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0005, now + t.start + t.duration)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now + t.start)
    osc.stop(now + t.start + t.duration + 0.05)
  }

  setTimeout(() => ctx.close(), 2500)
}

export function usePlannerAlarm() {
  const lastFiredKey = useRef<string>('')

  useEffect(() => {
    const check = () => {
      const now = new Date()
      const h = now.getHours()
      const m = now.getMinutes()

      if (m % 10 !== 0) return

      const currentKey = timeKey(h, m)
      if (lastFiredKey.current === currentKey) return

      const prevTotal = h * 60 + m - 10
      const prevKey = prevTotal >= 0
        ? timeKey(Math.floor(prevTotal / 60), prevTotal % 60)
        : ''

      const cur = DEFAULT_PLAN[currentKey]
      const prev = DEFAULT_PLAN[prevKey]

      if (cur !== prev && (cur || prev)) {
        playBell(cur ? 'start' : 'end')
      }
      lastFiredKey.current = currentKey
    }

    check()
    const interval = setInterval(check, 15000)
    return () => clearInterval(interval)
  }, [])
}
