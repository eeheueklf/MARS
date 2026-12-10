import { useEffect, useState } from 'react'
import { EVENT_COLORS } from '../types/todo'

// 설정에서 바꾼 색 — 팔레트의 원래 색 → 바꾼 색.
// 일정·할 일에는 원래 색이 그대로 저장되고 화면에 그릴 때만 바뀌므로, 바꾸면 그 색으로 칠한 것이 모두 같이 바뀐다.
export type PaletteOverrides = Record<string, string>

const HEX = /^#[0-9a-f]{6}$/i
const shown = (overrides: PaletteOverrides | null, c: string) => {
  const v = overrides?.[c]
  return typeof v === 'string' && HEX.test(v) ? v : c
}

// 화면이 쓰는 CSS 변수 --pal-N 을 채운다 (types/todo.ts 의 shownColor 가 이 변수를 가리킨다)
export function applyPalette(overrides: PaletteOverrides | null): void {
  EVENT_COLORS.forEach((c, i) => document.documentElement.style.setProperty(`--pal-${i}`, shown(overrides, c)))
}

export function usePalette() {
  const [overrides, setOverrides] = useState<PaletteOverrides>({})
  useEffect(() => { window.api.loadColors().then(o => setOverrides(o ?? {})) }, [])

  const update = (next: PaletteOverrides) => {
    setOverrides(next)
    applyPalette(next)
    window.api.saveColors(next)
  }

  return {
    colorOf: (c: string) => shown(overrides, c),
    setColor: (c: string, value: string) => update({ ...overrides, [c]: value }),
    reset: () => update({}),
    changed: EVENT_COLORS.some(c => shown(overrides, c).toLowerCase() !== c.toLowerCase()),
  }
}
