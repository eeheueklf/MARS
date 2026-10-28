import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import http from 'http'
import { storage } from './storage'
import { setBadgeMode, setFullMode } from './window'
import { createDeskCalWindow, destroyDeskCalWindow, isDeskCalOpen, relayoutDeskCal } from './deskCalWindow'

function broadcast(channel: string, payload: unknown, exceptSenderId?: number): void {
  for (const w of BrowserWindow.getAllWindows()) {
    if (w.isDestroyed()) continue
    if (exceptSenderId != null && w.webContents.id === exceptSenderId) continue
    w.webContents.send(channel, payload)
  }
}

export function registerStorageIpc(): void {
  const handlers: Array<[string, (data: any) => unknown, string | null]> = [
    ['todos:load',    () => storage.loadTodos(),              null],
    ['todos:save',    (data) => storage.saveTodos(data),      'todos'],
    ['notes:load',    () => storage.loadNotes(),              null],
    ['notes:save',    (data) => storage.saveNotes(data),      'notes'],
    ['settings:load', () => storage.loadSettings(),           null],
    ['settings:save', (data) => storage.saveSettings(data),   'settings'],
    ['inbox:load',    () => storage.loadInbox(),              null],
    ['inbox:save',    (data) => storage.saveInbox(data),      'inbox'],
    ['journals:load', () => storage.loadJournals(),           null],
    ['journals:save', (data) => storage.saveJournals(data),   'journals'],
    ['planner:load',  () => storage.loadPlanner(),            null],
    ['planner:save',  (data) => storage.savePlanner(data),    'planner'],
    ['wiki:load',     () => storage.loadWiki(),               null],
    ['wiki:save',     (data) => storage.saveWiki(data),       'wiki'],
  ]
  for (const [channel, fn, changeKey] of handlers) {
    ipcMain.handle(channel, (event, data) => {
      const result = fn(data)
      if (channel === 'settings:save') relayoutDeskCal()
      if (changeKey) broadcast('data:changed', changeKey, event.sender.id)
      return result
    })
  }
}

export function registerWindowIpc(): void {
  ipcMain.handle('window:close', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win) win.close()
  })

  ipcMain.handle('window:set-mode', (event, mode: 'badge' | 'full') => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    if (mode === 'badge') setBadgeMode(win)
    else setFullMode(win)
  })
}

export function registerDeskCalIpc(): void {
  ipcMain.handle('deskcal:is-open', () => isDeskCalOpen())
  ipcMain.handle('deskcal:open', () => {
    createDeskCalWindow()
    return true
  })
  ipcMain.handle('deskcal:close', () => {
    destroyDeskCalWindow()
    return true
  })
  ipcMain.handle('deskcal:toggle', () => {
    if (isDeskCalOpen()) {
      destroyDeskCalWindow()
      return false
    }
    createDeskCalWindow()
    return true
  })
}

export function registerAuthIpc(): void {
  ipcMain.handle('auth:open-external', (_, url: string) => shell.openExternal(url))

  ipcMain.handle('auth:start-google-server', async (event) => {
    return new Promise<number>((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1')
        const code = url.searchParams.get('code')
        const error = url.searchParams.get('error')
        const state = url.searchParams.get('state') ?? ''

        // 리다이렉트 외의 요청(favicon 등)은 서버를 닫지 않고 무시
        if (!code && !error) {
          res.writeHead(204)
          res.end()
          return
        }

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end('<html><body style="font-family:sans-serif;padding:40px"><h2>로그인 완료!</h2><p>이 탭을 닫고 앱으로 돌아오세요.</p></body></html>')

        server.close()
        if (code) {
          BrowserWindow.fromWebContents(event.sender)?.webContents.send('auth:callback', { code, state })
        }
      })

      const timeout = setTimeout(() => { server.close(); reject(new Error('timeout')) }, 5 * 60 * 1000)
      server.on('close', () => clearTimeout(timeout))
      server.on('error', reject)

      server.listen(0, '127.0.0.1', () => {
        resolve((server.address() as { port: number }).port)
      })
    })
  })
}

export function registerAutoLaunchIpc(): void {
  ipcMain.handle('app:get-auto-launch', () => app.getLoginItemSettings().openAtLogin)
  ipcMain.handle('app:set-auto-launch', (_, enabled: boolean) => {
    app.setLoginItemSettings({ openAtLogin: !!enabled })
    return app.getLoginItemSettings().openAtLogin
  })
}

export function registerDataIpc(): void {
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
    broadcast('data:changed', 'all', event.sender.id)
    return true
  })
}
