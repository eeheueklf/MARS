import { app, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initStorage, storage } from './storage'
import { createWindow, getMainWin } from './window'
import { registerStorageIpc, registerWindowIpc, registerDataIpc, registerDeskCalIpc, registerAuthIpc } from './ipc'
import { setupAutoUpdater, registerUpdateIpc } from './updater'
import { createDeskCalWindow } from './deskCalWindow'

// productName("MARS")과 무관하게 Electron 캐시/세션도 mars-widget 아래로 통일
app.setPath('userData', join(app.getPath('appData'), 'mars-widget'))

// 두 번째 인스턴스 실행 시 종료하고 기존 창에 포커스
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = getMainWin()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.mars-widget')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  initStorage()
  registerStorageIpc()
  registerWindowIpc()
  registerDataIpc()
  registerDeskCalIpc()
  registerUpdateIpc()
  registerAuthIpc()

  createWindow()

  const settings = storage.loadSettings() as { deskcal?: { enabled?: boolean } } | null
  if (settings?.deskcal?.enabled) createDeskCalWindow()

  if (!is.dev) setupAutoUpdater(getMainWin)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
