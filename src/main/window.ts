import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { storage, WindowState } from './storage'

const DEFAULT_WIDTH = 320
const DEFAULT_HEIGHT = 480
const MIN_WIDTH = 260
const MIN_HEIGHT = 360
const BADGE_WIDTH = 188
const BADGE_HEIGHT = 56

let mainWin: BrowserWindow | null = null
let currentMode: 'badge' | 'full' = 'full'
let saveStateTimer: NodeJS.Timeout | null = null
let savedPosition: [number, number] | null = null
let savedBadgePosition: [number, number] | null = null

export function getMainWin(): BrowserWindow | null {
  return mainWin
}

function isPositionOnScreen(x: number, y: number, w: number, h: number): boolean {
  return screen.getAllDisplays().some(d => {
    const b = d.workArea
    return x + w > b.x && x < b.x + b.width && y + h > b.y && y < b.y + b.height
  })
}

function computeInitialBounds(saved: WindowState | null): { x: number; y: number; width: number; height: number } {
  const { width: screenW, height: screenH } = screen.getPrimaryDisplay().workAreaSize
  const margin = 20

  const width = Math.max(saved?.width ?? DEFAULT_WIDTH, MIN_WIDTH)
  const height = Math.max(saved?.height ?? DEFAULT_HEIGHT, MIN_HEIGHT)

  let x: number
  let y: number
  if (saved?.x != null && saved?.y != null && isPositionOnScreen(saved.x, saved.y, width, height)) {
    x = saved.x
    y = saved.y
  } else {
    x = screenW - width - margin
    y = screenH - height - margin
  }
  return { x, y, width, height }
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

function trackBadgePositionOnMove(): void {
  if (!mainWin || mainWin.isDestroyed() || currentMode !== 'badge') return
  savedBadgePosition = mainWin.getPosition() as [number, number]
}

function attachWindowStatePersistence(win: BrowserWindow): void {
  win.on('resize', scheduleSaveWindowState)
  win.on('move', scheduleSaveWindowState)
  win.on('move', trackBadgePositionOnMove)
  win.on('close', () => {
    if (saveStateTimer) { clearTimeout(saveStateTimer); saveStateTimer = null }
    if (currentMode === 'full' && !win.isDestroyed()) {
      const [w, h] = win.getSize()
      const [x, y] = win.getPosition()
      storage.saveWindowState({ width: w, height: h, x, y })
    }
    if (mainWin === win) mainWin = null
  })
}

function loadRenderer(win: BrowserWindow): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

export function createWindow(): void {
  const saved = storage.loadWindowState()
  const bounds = computeInitialBounds(saved)

  const win = new BrowserWindow({
    ...bounds,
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
  attachWindowStatePersistence(win)

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  loadRenderer(win)
}

export function setBadgeMode(win: BrowserWindow): void {
  savedPosition = win.getPosition() as [number, number]
  currentMode = 'badge'
  win.setMinimumSize(BADGE_WIDTH, BADGE_HEIGHT)
  win.setSize(BADGE_WIDTH, BADGE_HEIGHT)
  win.setResizable(false)
  let x: number
  let y: number
  if (savedBadgePosition && isPositionOnScreen(savedBadgePosition[0], savedBadgePosition[1], BADGE_WIDTH, BADGE_HEIGHT)) {
    [x, y] = savedBadgePosition
  } else {
    const { width } = screen.getPrimaryDisplay().workAreaSize
    x = Math.round((width - BADGE_WIDTH) / 2)
    y = 10
  }
  win.setPosition(x, y)
  win.setAlwaysOnTop(true)
}

export function setFullMode(win: BrowserWindow): void {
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
