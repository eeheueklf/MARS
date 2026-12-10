import { app, BrowserWindow, ipcMain } from 'electron'
import { getSettings, saveSettings } from './storage'
import { patchSettings, Settings } from '../shared/settings'
import { resolveLang, STRINGS, Strings } from '../shared/i18n'

// 메인 프로세스가 띄우는 글(확인 창·트레이) — 지금 설정한 언어로
export const strings = (): Strings => STRINGS[resolveLang(getSettings().language, app.getLocale())]

// 설정이 바뀌면 그 설정을 쓰는 곳(테마·Claude Code 제안)이 따라 움직이게 알린다
type Listener = (next: Settings, prev: Settings) => void
const listeners = new Set<Listener>()
export function onSettingsChange(fn: Listener): void {
  listeners.add(fn)
}

export function registerSettingsIpc(): void {
  // 화면이 켜질 때 한 번, 기다리지 않고 받는다 (첫 화면부터 설정대로 그리게 — preload)
  ipcMain.on('settings:get', event => { event.returnValue = getSettings() })
  ipcMain.handle('settings:set', (event, patch: unknown) => {
    const prev = getSettings()
    const next = patchSettings(prev, patch)
    saveSettings(next)
    for (const fn of listeners) fn(next, prev)
    // 바꾼 화면은 이미 알고 있으니 다른 화면에만 알린다
    for (const win of BrowserWindow.getAllWindows()) {
      if (win.webContents !== event.sender) win.webContents.send('settings:changed', next)
    }
  })
}
