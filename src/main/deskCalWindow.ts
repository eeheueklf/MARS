import { BrowserWindow, screen, app } from 'electron'
import { join } from 'path'
import { execFile } from 'child_process'
import { is } from '@electron-toolkit/utils'
import { storage } from './storage'

let deskCalWin: BrowserWindow | null = null
let pushTimer: NodeJS.Timeout | null = null

// Windows 전용: 창을 Z-order 맨 아래로 밀어넣는다 (HWND_BOTTOM).
// Electron에는 "always on bottom" API가 없어서 user32!SetWindowPos를 호출.
function sendToBottomNow(win: BrowserWindow): void {
  if (process.platform !== 'win32') return
  if (win.isDestroyed()) return
  const buf = win.getNativeWindowHandle()
  // 64-bit Windows: HWND가 포인터이지만 하위 32bit로도 안전
  const hwnd = buf.length >= 8 ? buf.readBigUInt64LE().toString() : String(buf.readUInt32LE())
  // HWND_BOTTOM = 1, SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE = 0x13
  const script =
    "Add-Type -Namespace W -Name N -MemberDefinition '[DllImport(\"user32.dll\")] public static extern bool SetWindowPos(System.IntPtr hWnd, System.IntPtr hAfter, int x, int y, int cx, int cy, uint flags);' | Out-Null; " +
    `[W.N]::SetWindowPos([System.IntPtr]${hwnd}, [System.IntPtr]1, 0, 0, 0, 0, 0x13) | Out-Null`
  execFile(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', script],
    () => {}
  )
}

function scheduleSendToBottom(): void {
  if (pushTimer) clearTimeout(pushTimer)
  pushTimer = setTimeout(() => {
    pushTimer = null
    if (deskCalWin && !deskCalWin.isDestroyed()) sendToBottomNow(deskCalWin)
  }, 120)
}

function wireFocusGuard(win: BrowserWindow): void {
  // 다른 Electron 창(=메인 위젯 등)이 포커스되면 deskcal을 다시 바닥으로.
  const onFocus = (_: Electron.Event, focused: BrowserWindow) => {
    if (focused !== win) scheduleSendToBottom()
  }
  app.on('browser-window-focus', onFocus)
  app.on('browser-window-show', onFocus)

  // 비-Electron 창(브라우저·IDE 등)이 포커스를 가져가면 blur 이벤트가 뜬다. 바닥으로.
  const onBlur = () => scheduleSendToBottom()
  win.on('blur', onBlur)

  win.on('closed', () => {
    app.off('browser-window-focus', onFocus)
    app.off('browser-window-show', onFocus)
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null }
  })
}

export function getDeskCalWin(): BrowserWindow | null {
  return deskCalWin
}

export function isDeskCalOpen(): boolean {
  return !!deskCalWin && !deskCalWin.isDestroyed()
}

function loadDeskCalRenderer(win: BrowserWindow): void {
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/deskcal.html`)
  } else {
    win.loadFile(join(__dirname, '../renderer/deskcal.html'))
  }
}

// 왼쪽 주간 칸 너비 (날짜 칸 대비) — DeskCalApp.css 의 --dc-week-col 과 맞출 것
const WEEK_COL_RATIO = 1.4

// 달력 크기 = 작업영역 높이 대비 비율. 기준(85%)일 때 확대 1배.
// renderer/src/types/settings.ts 의 DESKCAL_* 값과 맞출 것
const BASE_SCALE = 0.85
const MIN_SCALE = 0.5
const MAX_SCALE = 1

function readDeskCalScale(): number {
  const s = storage.loadSettings() as { deskcal?: { scale?: number } } | null
  const v = s?.deskcal?.scale
  if (typeof v !== 'number' || !Number.isFinite(v)) return BASE_SCALE
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, v))
}

// 작업영역에 맞춰 "셀이 정사각형이 되는" 창 크기를 계산 (우측 정렬)
// 글자·여백은 renderer 에서 CSS zoom(scale / BASE_SCALE)으로 같이 커지므로 고정 치수도 zoom 배
function computeDeskCalBounds(): { x: number; y: number; width: number; height: number } {
  const area = screen.getPrimaryDisplay().workArea
  const margin = 24
  const scale = readDeskCalScale()
  const zoom = scale / BASE_SCALE
  const chromeV = 170 * zoom   // 헤더·요일줄·세로 패딩
  const chromeH = 72 * zoom    // 좌우 패딩
  const cols = 7 + WEEK_COL_RATIO
  // 칸 크기는 세로·가로 한도 중 작은 쪽에 맞춘다 — 창을 따로 자르면 칸(정사각형)이 넘쳐 잘림
  const maxH = Math.min(Math.round(area.height * scale), area.height - margin * 2)
  const maxW = area.width - margin * 2
  const cellH = Math.max(20, Math.floor(Math.min((maxH - chromeV) / 6, (maxW - chromeH) / cols)))
  const width = Math.round(cellH * cols + chromeH)
  const height = Math.round(cellH * 6 + chromeV)
  const x = area.x + area.width - width - margin
  const y = area.y + Math.round((area.height - height) / 2)
  return { x, y, width, height }
}

// 설정(달력 크기)이 바뀌었을 때 창 크기를 다시 맞춘다
export function relayoutDeskCal(): void {
  if (!deskCalWin || deskCalWin.isDestroyed()) return
  const next = computeDeskCalBounds()
  const cur = deskCalWin.getBounds()
  if (cur.x === next.x && cur.y === next.y && cur.width === next.width && cur.height === next.height) return
  deskCalWin.setBounds(next)
}

export function createDeskCalWindow(): BrowserWindow {
  if (isDeskCalOpen()) return deskCalWin!

  const bounds = computeDeskCalBounds()

  const win = new BrowserWindow({
    ...bounds,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    focusable: true,
    hasShadow: false,
    show: false,
    alwaysOnTop: false,
    icon: join(__dirname, '../../resources/icon.ico'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
    },
  })

  deskCalWin = win
  win.setVisibleOnAllWorkspaces(true)
  win.setMenuBarVisibility(false)

  // display 변경 시 작업 영역에 맞춤
  const relayout = () => {
    if (!deskCalWin || deskCalWin.isDestroyed()) return
    deskCalWin.setBounds(computeDeskCalBounds())
  }
  screen.on('display-metrics-changed', relayout)
  screen.on('display-added', relayout)
  screen.on('display-removed', relayout)

  win.once('ready-to-show', () => {
    if (!deskCalWin || deskCalWin.isDestroyed()) return
    deskCalWin.showInactive()
    // show 직후엔 가장 위에 올라와 있을 수 있으니 바로 바닥으로 밀어넣는다
    scheduleSendToBottom()
    // 메인 위젯 등 다른 창들도 다시 맨 위로 올려서 바로 자연스럽게 보이게 한다
    for (const w of BrowserWindow.getAllWindows()) {
      if (w !== win && !w.isDestroyed()) w.moveTop()
    }
  })

  wireFocusGuard(win)

  win.on('closed', () => {
    screen.off('display-metrics-changed', relayout)
    screen.off('display-added', relayout)
    screen.off('display-removed', relayout)
    deskCalWin = null
  })

  loadDeskCalRenderer(win)
  return win
}

export function destroyDeskCalWindow(): void {
  if (!deskCalWin) return
  if (!deskCalWin.isDestroyed()) deskCalWin.close()
  deskCalWin = null
}
