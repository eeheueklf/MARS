import { ipcMain, nativeTheme } from 'electron'
import { storage } from './storage'
import { getMainWin } from './window'

// 화면 테마 — Electron 의 nativeTheme 에 맡긴다.
// themeSource 를 바꾸면 렌더러의 prefers-color-scheme 이 따라 바뀌고, theme.css 가 그에 맞춰 색을 고른다.
export type ThemeSource = 'system' | 'light' | 'dark'
const SOURCES: readonly ThemeSource[] = ['system', 'light', 'dark']
const isSource = (v: unknown): v is ThemeSource => SOURCES.includes(v as ThemeSource)

// 창 바탕과 제목 표시줄의 창 버튼 색 — theme.css 의 --c-bg·--c-text 와 같아야 한다 (test/theme.test.mjs 가 확인)
export function windowColors(): { bg: string; symbol: string } {
  return nativeTheme.shouldUseDarkColors
    ? { bg: '#191919', symbol: '#e6e6e6' }
    : { bg: '#ffffff', symbol: '#1c1c1c' }
}

// 창을 만들기 전에 부른다 (첫 창부터 저장한 테마의 색으로 열리게)
export function registerThemeIpc(): void {
  const saved = storage.loadTheme()
  nativeTheme.themeSource = isSource(saved) ? saved : 'system'

  // 설정을 바꿨거나 '시스템 따라'일 때 Windows 테마가 바뀌면 — 창 바탕·창 버튼도 같이 바꾼다
  nativeTheme.on('updated', () => {
    const win = getMainWin()
    if (!win || win.isDestroyed()) return
    const { bg, symbol } = windowColors()
    win.setBackgroundColor(bg)
    win.setTitleBarOverlay({ color: bg, symbolColor: symbol })
  })

  ipcMain.handle('theme:get', () => nativeTheme.themeSource)
  ipcMain.handle('theme:set', (_, source: unknown) => {
    if (isSource(source)) {
      storage.saveTheme(source)
      nativeTheme.themeSource = source
    }
    return nativeTheme.themeSource
  })
}
