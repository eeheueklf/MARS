import { BrowserWindow, ipcMain } from 'electron'
import { autoUpdater } from 'electron-updater'

export function setupAutoUpdater(getMainWin: () => BrowserWindow | null): void {
  autoUpdater.forceDevUpdateConfig = false
  autoUpdater.autoDownload = true
  autoUpdater.disableWebInstaller = false
  autoUpdater.allowDowngrade = false

  autoUpdater.on('update-available', () => {
    getMainWin()?.webContents.send('update:available')
  })

  autoUpdater.on('update-downloaded', () => {
    getMainWin()?.webContents.send('update:downloaded')
  })

  autoUpdater.on('error', (err) => {
    console.error('[updater] error:', err?.message ?? err)
  })

  autoUpdater.checkForUpdates().catch((err) => {
    console.error('[updater] checkForUpdates failed:', err?.message ?? err)
  })

  // 1시간마다 재확인
  setInterval(() => {
    autoUpdater.checkForUpdates().catch((err) => {
      console.error('[updater] periodic check failed:', err?.message ?? err)
    })
  }, 60 * 60 * 1000)
}

export function registerUpdateIpc(): void {
  ipcMain.handle('update:install', () => {
    autoUpdater.quitAndInstall()
  })
}
