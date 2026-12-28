import { app, BrowserWindow, screen, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { storage, WindowState } from './storage'
import { windowColors } from './theme'

const DEFAULT_WIDTH = 1200
const DEFAULT_HEIGHT = 780
const MIN_WIDTH = 860   // 사이드바 280 + 시간표
const MIN_HEIGHT = 520
// 기본 제목 표시줄 대신 앱 바탕 위에 창 버튼만 얹는다 — CalendarApp.css 의 --cal-titlebar-h 와 맞출 것
const TITLEBAR_H = 48

let mainWin: BrowserWindow | null = null
let saveStateTimer: NodeJS.Timeout | null = null
// 트레이 메뉴의 '종료'·업데이트 설치 등 진짜 종료일 때만 창을 닫는다 (그 외 × 는 트레이로 숨기기)
let quitting = false

// 브라우저는 사용자 조작 여부에 따라 beforeunload 취소를 무시할 수 있다.
// 새로고침·종료를 시작하기 전에 편집기와 디스크 저장을 모두 확인한다.
function protectEdits(win: BrowserWindow): void {
  const wc = win.webContents
  let ready = false
  let pending: 'quit' | 'reload' | undefined
  const reset = () => { ready = false; pending = undefined }
  wc.on('did-navigate', reset)
  wc.on('render-process-gone', reset)
  wc.ipc.on('app:editor-ready', () => { ready = true })
  const prepare = (action: 'quit' | 'reload') => {
    if (pending) return
    pending = action
    wc.send('app:prepare-leave')
  }
  wc.ipc.on('app:prepared', (_, saved: boolean) => {
    const action = pending
    pending = undefined
    if (!action) return
    if (!saved) {
      win.show()
      win.focus()
    } else if (action === 'reload') {
      wc.reload()
    } else {
      quitting = true
      app.quit()
    }
  })
  wc.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.code !== 'F5') return
    event.preventDefault()
    if (ready) prepare('reload')
    else wc.reload()
  })
  const beforeQuit = (event: Electron.Event) => {
    if (!ready || quitting) { quitting = true; return }
    event.preventDefault()
    prepare('quit')
  }
  app.on('before-quit', beforeQuit)
  win.once('closed', () => app.off('before-quit', beforeQuit))
}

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
  const area = screen.getPrimaryDisplay().workArea
  // 예전 위젯(320×480)의 저장값은 지금 창에 맞지 않으므로 무시하고 가운데에 새로 연다
  const usable = saved && saved.width >= MIN_WIDTH && saved.height >= MIN_HEIGHT ? saved : null

  const width = Math.min(usable?.width ?? DEFAULT_WIDTH, area.width)
  const height = Math.min(usable?.height ?? DEFAULT_HEIGHT, area.height)

  if (usable?.x != null && usable?.y != null && isPositionOnScreen(usable.x, usable.y, width, height)) {
    return { x: usable.x, y: usable.y, width, height }
  }
  return {
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height,
  }
}

function saveWindowStateNow(win: BrowserWindow): void {
  // 최대화·최소화 상태의 크기는 저장하지 않는다 (다음 실행 때 원래 크기로)
  if (win.isDestroyed() || win.isMaximized() || win.isMinimized()) return
  const { x, y, width, height } = win.getBounds()
  storage.saveWindowState({ width, height, x, y })
}

function attachWindowStatePersistence(win: BrowserWindow): void {
  const schedule = () => {
    if (saveStateTimer) clearTimeout(saveStateTimer)
    saveStateTimer = setTimeout(() => saveWindowStateNow(win), 400)
  }
  win.on('resize', schedule)
  win.on('move', schedule)
  win.on('close', (e) => {
    if (saveStateTimer) { clearTimeout(saveStateTimer); saveStateTimer = null }
    saveWindowStateNow(win)
    // × 는 종료가 아니라 트레이로 숨기기 — 트레이 아이콘으로 다시 연다
    if (!quitting) {
      e.preventDefault()
      win.hide()
    }
  })
  win.on('closed', () => {
    if (mainWin === win) mainWin = null
  })
}

function isHttps(url: string): boolean {
  try { return new URL(url).protocol === 'https:' } catch { return false }
}

function loadRenderer(win: BrowserWindow): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

export function createWindow(): void {
  const bounds = computeInitialBounds(storage.loadWindowState())

  const { bg, symbol } = windowColors()
  const win = new BrowserWindow({
    ...bounds,
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    title: 'MARS',
    autoHideMenuBar: true,
    backgroundColor: bg,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: bg, symbolColor: symbol, height: TITLEBAR_H },
    show: false,
    icon: join(__dirname, '../../resources/icon.ico'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // 화면은 Node 를 직접 쓰지 못하고 preload 가 내준 window.api 만 쓴다 — Electron 기본값과 같지만 바뀌지 않게 적어 둔다
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  mainWin = win
  protectEdits(win)
  win.webContents.on('will-prevent-unload', () => {
    quitting = false
    win.show()
    win.focus()
  })
  attachWindowStatePersistence(win)

  win.once('ready-to-show', () => win.show())

  // 새 창은 열지 않는다 — https 주소만 기본 브라우저로 넘긴다
  win.webContents.setWindowOpenHandler((details) => {
    if (isHttps(details.url)) shell.openExternal(details.url)
    return { action: 'deny' }
  })
  // 이 창은 앱 화면만 보여 준다 — 다른 주소로 가는 것(끌어다 놓은 파일 등)을 막는다. 같은 주소(새로고침)는 둔다
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault()
  })

  loadRenderer(win)
}
