import { EVENT_COLORS, paletteKey } from '../types/todo'
import { L } from '../i18n'
import { updateSettings, useSettings } from './useSettings'

// 설정에서 바꾼 색·붙인 이름 — 팔레트의 원래 색 → 바꾼 색·이름.
// 일정·할 일에는 원래 색이 그대로 저장되고 화면에 그릴 때만 바뀌므로, 바꾸면 그 색으로 칠한 것이 모두 같이 바뀐다.
export type PaletteOverrides = Record<string, string>

// 예전 팔레트의 색에 걸어 둔 것은 지금 팔레트의 같은 자리 색의 것으로 읽는다
const current = (overrides: PaletteOverrides | null): PaletteOverrides =>
  Object.fromEntries(Object.entries(overrides ?? {}).map(([c, v]) => [paletteKey(c), v]))

const HEX = /^#[0-9a-f]{6}$/i
const shown = (colors: PaletteOverrides, c: string) => {
  const v = colors[c]
  return typeof v === 'string' && HEX.test(v) ? v : c
}

// 화면이 쓰는 CSS 변수 --pal-N 을 채운다 (types/todo.ts 의 shownColor 가 이 변수를 가리킨다)
export function applyPalette(overrides: PaletteOverrides | null): void {
  const colors = current(overrides)
  EVENT_COLORS.forEach((c, i) => document.documentElement.style.setProperty(`--pal-${i}`, shown(colors, c)))
}

export function usePalette() {
  const settings = useSettings()
  const colors = current(settings.colors)
  const names = current(settings.colorNames)

  // 이 색을 바꿨나 — 색을 바꿨거나 이름을 붙였거나
  const changedOne = (c: string) => shown(colors, c).toLowerCase() !== c.toLowerCase() || !!names[c]?.trim()
  const without = (all: PaletteOverrides, c: string) => {
    const { [c]: _, ...rest } = all
    return rest
  }

  const setColors = (next: PaletteOverrides) => {
    applyPalette(next)
    updateSettings({ colors: next })
  }

  return {
    colorOf: (c: string) => shown(colors, c),
    setColor: (c: string, value: string) => setColors({ ...colors, [c]: value }),
    // 붙인 이름 (없으면 빈 글) — 입력칸에 그대로 넣는다
    customName: (c: string) => names[c] ?? '',
    // 보여 줄 이름 — 붙인 이름, 없으면 처음부터 붙어 있는 이름. 그것도 없는 색은 이름 없이 색만 보인다 (빈 글)
    nameOf: (c: string) => names[c]?.trim() || L.settings.colorDefaultNames[c] || '',
    // 색 버튼의 풍선말·화면 낭독기가 읽을 이름 — 보여 줄 이름, 없으면 색 이름
    labelOf: (c: string) => names[c]?.trim() || L.settings.colorDefaultNames[c] || L.settings.colorNames[c],
    // 비우면 처음 이름으로 (없으면 이름 없는 색으로) 돌아간다
    setName: (c: string, value: string) => {
      const rest = without(names, c)
      updateSettings({ colorNames: value.trim() ? { ...rest, [c]: value } : rest })
    },
    // 이 색만 처음대로 — 색과 이름 모두
    changedOne,
    resetOne: (c: string) => {
      const next = without(colors, c)
      applyPalette(next)
      updateSettings({ colors: next, colorNames: without(names, c) })
    },
    reset: () => {
      applyPalette({})
      updateSettings({ colors: {}, colorNames: {} })
    },
    changed: EVENT_COLORS.some(changedOne),
  }
}
