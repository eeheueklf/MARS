import { app, shell, BrowserWindow, ipcMain, screen } from 'electron'

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { storage } from './storage'

function createWindow(): void {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  const winWidth = 320
  const winHeight = 480
  const margin = 20
  const win = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    x: width - winWidth - margin,
    y: height - winHeight - margin,
    alwaysOnTop: true,
    frame: false,
    resizable: true,
    transparent: true,
    icon: join(__dirname, '../../resources/iconr.ico'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webviewTag: true
    }
  })

  win.setVisibleOnAllWorkspaces(true)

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
  ipcMain.handle('music:load',     () => storage.loadMusic())
  ipcMain.handle('music:save',     (_, data) => storage.saveMusic(data))

  let musicWin: BrowserWindow | null = null

  ipcMain.handle('music:play', (_, url: string) => {
    if (musicWin && !musicWin.isDestroyed()) {
      musicWin.loadURL(url)
      return
    }
    musicWin = new BrowserWindow({ width: 400, height: 300, show: false, webPreferences: { sandbox: false } })
    musicWin.webContents.setAudioMuted(false)
    musicWin.loadURL(url)
    musicWin.on('closed', () => { musicWin = null })
  })

  ipcMain.handle('music:stop', () => {
    if (musicWin && !musicWin.isDestroyed()) {
      musicWin.destroy()
      musicWin = null
    }
  })

  let savedPosition: [number, number] | null = null

  ipcMain.handle('window:set-mode', (event, mode: 'badge' | 'full') => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    if (mode === 'badge') {
      savedPosition = win.getPosition() as [number, number]
      win.setSize(188, 56)
      win.setResizable(false)
      const { width } = screen.getPrimaryDisplay().workAreaSize
      win.setPosition(Math.round((width - 188) / 2), 10)
      win.setAlwaysOnTop(true)
    } else {
      win.setSize(320, 480)
      win.setResizable(true)
      if (savedPosition) win.setPosition(savedPosition[0], savedPosition[1])
      win.setAlwaysOnTop(false)
    }
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
