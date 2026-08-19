import { app, shell, BrowserWindow, ipcMain, screen, dialog } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { autoUpdater } from 'electron-updater'
import { storage } from './storage'

// productName("MARS")과 무관하게 Electron 캐시/세션도 mars-widget 아래로 통일
app.setPath('userData', join(app.getPath('appData'), 'mars-widget'))

const DEFAULT_WIDTH = 320
const DEFAULT_HEIGHT = 480
const MIN_WIDTH = 260
const MIN_HEIGHT = 360
const BADGE_WIDTH = 188
const BADGE_HEIGHT = 56

let mainWin: BrowserWindow | null = null
let currentMode: 'badge' | 'full' = 'full'
let saveStateTimer: NodeJS.Timeout | null = null

function isPositionOnScreen(x: number, y: number, w: number, h: number): boolean {
  return screen.getAllDisplays().some(d => {
    const b = d.workArea
    return x + w > b.x && x < b.x + b.width && y + h > b.y && y < b.y + b.height
  })
}

function scheduleSaveWindowState(): void {
  if (!mainWin || mainWin.isDestroyed() || currentMode !== 'full') return
  if (saveStateTimer) clearTimeout(saveStateTimer)
  saveStateTimer = setTimeout(() => {
    if (!mainWin || mainWin.isDestroyed()) return
    const [w, h] = mainWin.getSize()
    const [x, y] = mainWin.getPosition()
    storage.saveWindowState({ width: w, height: h, x, y })
  }, 400)
}

function createWindow(): void {
  const saved = storage.loadWindowState()
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize
  const margin = 20

  const winWidth = Math.max(saved?.width ?? DEFAULT_WIDTH, MIN_WIDTH)
  const winHeight = Math.max(saved?.height ?? DEFAULT_HEIGHT, MIN_HEIGHT)

  let winX: number
  let winY: number
  if (saved?.x != null && saved?.y != null && isPositionOnScreen(saved.x, saved.y, winWidth, winHeight)) {
    winX = saved.x
    winY = saved.y
  } else {
    winX = screenW - winWidth - margin
    winY = screenH - winHeight - margin
  }

  const win = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: winX,
    y: winY,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    alwaysOnTop: false,
    frame: false,
    resizable: true,
    transparent: true,
    icon: join(__dirname, '../../resources/icon.ico'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webviewTag: true
    }
  })

  mainWin = win
  currentMode = 'full'

  win.setVisibleOnAllWorkspaces(true)

  win.on('resize', scheduleSaveWindowState)
  win.on('move', scheduleSaveWindowState)
  win.on('close', () => {
    if (saveStateTimer) { clearTimeout(saveStateTimer); saveStateTimer = null }
    if (currentMode === 'full' && !win.isDestroyed()) {
      const [w, h] = win.getSize()
      const [x, y] = win.getPosition()
      storage.saveWindowState({ width: w, height: h, x, y })
    }
    if (mainWin === win) mainWin = null
  })

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.mars-widget')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.handle('todos:load',     () => storage.loadTodos())
  ipcMain.handle('todos:save',     (_, data) => storage.saveTodos(data))
  ipcMain.handle('notes:load',     () => storage.loadNotes())
  ipcMain.handle('notes:save',     (_, data) => storage.saveNotes(data))
  ipcMain.handle('settings:load',  () => storage.loadSettings())
  ipcMain.handle('settings:save',  (_, data) => storage.saveSettings(data))
  ipcMain.handle('inbox:load',     () => storage.loadInbox())
  ipcMain.handle('inbox:save',     (_, data) => storage.saveInbox(data))
  ipcMain.handle('journals:load',  () => storage.loadJournals())
  ipcMain.handle('journals:save',  (_, data) => storage.saveJournals(data))
  ipcMain.handle('planner:load',   () => storage.loadPlanner())
  ipcMain.handle('planner:save',   (_, data) => storage.savePlanner(data))

  let savedPosition: [number, number] | null = null

  ipcMain.handle('window:close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win) win.close()
  })

  ipcMain.handle('window:set-mode', (event, mode: 'badge' | 'full') => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    if (mode === 'badge') {
      savedPosition = win.getPosition() as [number, number]
      currentMode = 'badge'
      win.setMinimumSize(BADGE_WIDTH, BADGE_HEIGHT)
      win.setSize(BADGE_WIDTH, BADGE_HEIGHT)
      win.setResizable(false)
      const { width } = screen.getPrimaryDisplay().workAreaSize
      win.setPosition(Math.round((width - BADGE_WIDTH) / 2), 10)
      win.setAlwaysOnTop(true)
    } else {
      const saved = storage.loadWindowState()
      const w = Math.max(saved?.width ?? DEFAULT_WIDTH, MIN_WIDTH)
      const h = Math.max(saved?.height ?? DEFAULT_HEIGHT, MIN_HEIGHT)
      win.setMinimumSize(MIN_WIDTH, MIN_HEIGHT)
      win.setSize(w, h)
      win.setResizable(true)
      if (savedPosition) win.setPosition(savedPosition[0], savedPosition[1])
      win.setAlwaysOnTop(false)
      currentMode = 'full'
    }
  })

  createWindow()

  if (!is.dev) {
    autoUpdater.forceDevUpdateConfig = false
    autoUpdater.autoDownload = true
    autoUpdater.disableWebInstaller = false
    autoUpdater.allowDowngrade = false

    autoUpdater.on('update-available', () => {
      mainWin?.webContents.send('update:available')
    })

    autoUpdater.on('update-downloaded', () => {
      mainWin?.webContents.send('update:downloaded')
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

  ipcMain.handle('update:install', () => {
    autoUpdater.quitAndInstall()
  })

  ipcMain.handle('data:clear-all', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const { response } = await dialog.showMessageBox(win!, {
      type: 'warning',
      buttons: ['취소', '초기화'],
      defaultId: 0,
      cancelId: 0,
      title: '기록 초기화',
      message: '모든 로컬 기록을 삭제할까요?',
      detail: '할 일, 메모, 일기, 플래너 기록이 모두 삭제됩니다. 이 작업은 되돌릴 수 없어요.\n(창 위치와 설정은 유지됩니다.)',
    })
    if (response !== 1) return false
    storage.clearAllRecords()
    win?.webContents.reload()
    return true
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
