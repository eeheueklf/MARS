import { app } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { initStorage, storage, flushPendingWritesSync } from './storage'
import { createWindow, getMainWin } from './window'
import { registerStorageIpc, registerWindowIpc, registerDataIpc, registerDeskCalIpc, registerAuthIpc, registerAutoLaunchIpc } from './ipc'
import { setupAutoUpdater, registerUpdateIpc } from './updater'
import { createDeskCalWindow } from './deskCalWindow'

// productName("MARS")과 무관하게 Electron 캐시/세션도 mars-widget 아래로 통일
app.setPath('userData', join(app.getPath('appData'), 'mars-widget'))
app.commandLine.appendSwitch('no-sandbox')

// 두 번째 인스턴스 실행 시 종료하고 기존 창에 포커스
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = getMainWin()
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    } else if (app.isReady()) {
      openMainWindow()
    }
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
  registerStorageIpc()
  registerWindowIpc()
  registerDataIpc()
  registerDeskCalIpc()
  registerUpdateIpc()
  registerAuthIpc()
  registerAutoLaunchIpc()

  openMainWindow()

  const settings = storage.loadSettings() as { deskcal?: { enabled?: boolean } } | null
  if (settings?.deskcal?.enabled) createDeskCalWindow()

  if (!is.dev) setupAutoUpdater(getMainWin)

  app.on('activate', () => {
    if (!getMainWin()) openMainWindow()
  })
})

// 메인 창을 닫으면(X) 바탕화면 달력 등 다른 창이 남아 있어도 앱 전체를 종료한다.
// (달력 창이 남으면 window-all-closed가 안 불려 프로세스가 살아있고, 재실행도 막힘)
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
