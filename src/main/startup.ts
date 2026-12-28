import { app } from 'electron'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initStorage, startBackups, flushPendingWritesSync } from './storage'
import { createWindow, getMainWin } from './window'
import { registerStorageIpc, registerDataIpc, registerAutoLaunchIpc, registerClaudeUsageIpc, registerReminders, registerViewIpc } from './ipc'
import { setupAutoUpdater, registerUpdateIpc } from './updater'
import { createTray } from './tray'
import { initTheme } from './theme'
import { registerSettingsIpc } from './settings'

export function start(): void {
  app.on('second-instance', showMainWindow)
  electronApp.setAppUserModelId('com.mars-widget')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  initStorage()
  startBackups()
  registerStorageIpc()
  registerDataIpc()
  registerUpdateIpc()
  registerAutoLaunchIpc()
  registerClaudeUsageIpc(showMainWindow)
  registerViewIpc()
  registerSettingsIpc()
  initTheme()

  createWindow()
  registerReminders(showMainWindow)
  createTray(showMainWindow)

  if (!is.dev) setupAutoUpdater(getMainWin)
}

// 트레이로 숨겨 둔 창을 다시 보이게 한다. 창이 없으면 새로 만든다.
function showMainWindow(): void {
  const win = getMainWin()
  if (!win || win.isDestroyed()) {
    createWindow()
    return
  }
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

// 창이 실제로 닫히는 건 종료할 때뿐 (× 는 트레이로 숨기기, window.ts) — 그때 앱도 끝낸다.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// 종료 직전에 대기 중인 디스크 쓰기를 모두 반영 (디바운스 중이던 저장 손실 방지)
app.on('will-quit', () => {
  flushPendingWritesSync()
})
