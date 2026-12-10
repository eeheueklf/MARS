import { useSyncExternalStore } from 'react'
import type { Settings, SettingsPatch, WeekStartDay } from '../../../shared/settings'
import { setWeekStartDay } from '../utils/date'

// 설정 — main 프로세스가 data/settings.json 에 두고, 화면은 켤 때 받은 것(api.settings)을 들고 있다.
// 바꾸면 화면에 바로 반영하고 main 에 알려 저장한다 (main 이 테마·Claude Code 제안에 적용한다).
let current: Settings = window.api.settings
const listeners = new Set<() => void>()

function apply(next: Settings): void {
  current = next
  setWeekStartDay(next.weekStart)  // 날짜 계산(utils/date.ts)이 쓰는 값
  listeners.forEach(fn => fn())
}

export const getSettings = (): Settings => current
export function updateSettings(patch: SettingsPatch): void {
  apply({ ...current, ...patch })
  window.api.setSettings(patch)
}

setWeekStartDay(current.weekStart)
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
