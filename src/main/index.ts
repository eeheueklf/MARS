import { app } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initStorage, startBackups, flushPendingWritesSync } from './storage'
import { createWindow, getMainWin } from './window'
import { registerStorageIpc, registerDataIpc, registerAutoLaunchIpc, registerClaudeUsageIpc, registerReminders, registerViewIpc } from './ipc'
import { setupAutoUpdater, registerUpdateIpc } from './updater'
import { createTray } from './tray'
import { initTheme } from './theme'
import { registerSettingsIpc } from './settings'

// productName("MARS")과 무관하게 Electron 캐시/세션도 mars-widget 아래로 통일
app.setPath('userData', join(app.getPath('appData'), 'mars-widget'))

// 두 번째 인스턴스 실행 시 종료하고 기존 창에 포커스
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (app.isReady()) showMainWindow()
  })
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.mars-widget')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
    // F5: 해당 창 새로고침
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.code === 'F5') {
        event.preventDefault()
        window.webContents.reload()
      }
    })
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

  openMainWindow()
  registerReminders(showMainWindow)
  createTray(showMainWindow)

  if (!is.dev) setupAutoUpdater(getMainWin)

  app.on('activate', () => {
    if (!getMainWin()) openMainWindow()
  })
})

// 트레이로 숨겨 둔 창을 다시 보이게 한다. 창이 없으면 새로 만든다.
function showMainWindow(): void {
  const win = getMainWin()
  if (!win || win.isDestroyed()) {
    openMainWindow()
    return
  }
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

// 창이 실제로 닫히는 건 종료할 때뿐 (× 는 트레이로 숨기기, window.ts) — 그때 앱도 끝낸다.
function openMainWindow(): void {
  createWindow()
  getMainWin()?.on('closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// 종료 직전에 대기 중인 디스크 쓰기를 모두 반영 (디바운스 중이던 저장 손실 방지)
app.on('before-quit', () => {
  flushPendingWritesSync()
})
