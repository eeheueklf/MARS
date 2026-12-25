import { useSyncExternalStore } from 'react'
import type { Settings, SettingsPatch, WeekStartDay } from '../../../shared/settings'
import { resolveLang } from '../../../shared/i18n'
import { setWeekStartDay } from '../utils/date'
import { holidaysOn } from '../../../shared/holidays'
import { L, setLang } from '../i18n'

// 설정 — main 프로세스가 data/settings.json 에 두고, 화면은 켤 때 받은 것(api.settings)을 들고 있다.
// 바꾸면 화면에 바로 반영하고 main 에 알려 저장한다 (main 이 테마·Claude Code 제안에 적용한다).
let current: Settings = window.api.settings
const listeners = new Set<() => void>()

// 화면 밖에서 쓰는 값들 — 날짜 계산(utils/date.ts)의 한 주 시작, 지금 언어의 글(i18n.ts)
function sync(s: Settings): void {
  setWeekStartDay(s.weekStart)
  setLang(resolveLang(s.language, navigator.language))
}

function apply(next: Settings): void {
  current = next
  sync(next)
  listeners.forEach(fn => fn())
}

export const getSettings = (): Settings => current
export function updateSettings(patch: SettingsPatch): void {
  apply({ ...current, ...patch })
  window.api.setSettings(patch)
}

sync(current)
window.api.onSettingsChanged(apply)  // 다른 창에서 바꾼 것

// 예전에는 한 주 시작을 화면 쪽 저장소(localStorage)에 두었다 — 한 번 옮기고 지운다
try {
  const old = localStorage.getItem('mars.weekStart')
  if (old !== null) {
    localStorage.removeItem('mars.weekStart')
    if (old === '1') updateSettings({ weekStart: 1 })
  }
} catch { /* 못 읽으면 기본값대로 */ }

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export const useSettings = (): Settings => useSyncExternalStore(subscribe, getSettings)
// 한 주 시작 요일 — 설정에서 바꾸면 이 값을 쓰는 화면이 다시 그려진다
export const useWeekStart = (): WeekStartDay => useSettings().weekStart
// 공휴일을 보이나 — 고르지 않았으면 한국어로 쓸 때만
export const showsHolidays = (s: Settings): boolean => s.holidays ?? resolveLang(s.language, navigator.language) === 'ko'
// 그날의 공휴일 이름 (공휴일이 아니거나 설정에서 껐으면 없다)
export function useHolidayName(): (date: string) => string | undefined {
  const on = showsHolidays(useSettings())
  return date => (on && holidaysOn(date).map(h => L.holidays[h]).join(' · ')) || undefined
}
