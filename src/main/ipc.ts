import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import http from 'http'
import { storage } from './storage'
import { mergeUsage, scanClaudeUsage, ScanResult } from './claudeUsage'
import { buildSegments, localDay, mergeSegments } from './claudeActivity'
import { summarizeSegments } from './claudeSummary'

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
    ['journals:load', () => storage.loadJournals(),           null],
    ['journals:save', (data) => storage.saveJournals(data),   'journals'],
    ['wiki:load',     () => storage.loadWiki(),               null],
    ['wiki:save',     (data) => storage.saveWiki(data),       'wiki'],
  ]
  for (const [channel, fn, changeKey] of handlers) {
    ipcMain.handle(channel, (event, data) => {
      const result = fn(data)
      if (changeKey) broadcast('data:changed', changeKey, event.sender.id)
      return result
    })
  }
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

const ACTIVITY_DAYS = 7        // 오늘 포함 며칠 전까지의 구간을 제안하나
const ACTIVITY_KEEP_DAYS = 30  // 이름·확정/무시 기록을 얼마나 두나

function daysAgoStart(n: number): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d.getTime()
}

// 대화 기록 읽기 — 토큰 사용량을 쌓아 둔 기록에 합치고, 제안 기능을 켰으면 같은 읽기에서 활동도 모은다.
// 읽는 중에 또 부르면 같은 결과를 기다린다. 활동이 필요한데 지금 읽기에 없으면 끝난 뒤 한 번 더 읽는다.
let scanning: { withActivity: boolean; p: Promise<ScanResult> } | null = null
function scanTranscripts(): Promise<ScanResult> {
  const withActivity = storage.loadClaudeActivity().enabled
  if (scanning && (scanning.withActivity || !withActivity)) return scanning.p
  const p: Promise<ScanResult> = (scanning?.p.catch(() => null) ?? Promise.resolve())
    .then(() => {
      const stored = storage.loadClaudeUsage()
      return scanClaudeUsage(stored, withActivity ? daysAgoStart(ACTIVITY_DAYS) : undefined)
        .then(fresh => {
          const usage = mergeUsage(stored, fresh.usage)
          storage.saveClaudeUsage(usage)
          return { ...fresh, usage }
        })
    })
    .finally(() => { if (scanning?.p === p) scanning = null })
  scanning = { withActivity, p }
  return p
}

export type ActivityProposal = { id: string; date: string; start: string; end: string; name: string; project: string }

// 확정·무시하지 않은 최근 구간 — 이름이 없는 구간은 claude 로 요약해 저장해 둔다
async function loadProposals(): Promise<ActivityProposal[]> {
  if (!storage.loadClaudeActivity().enabled) return []
  const { activity } = await scanTranscripts()
  if (!activity) return []
  const fromDay = localDay(daysAgoStart(ACTIVITY_DAYS))
  const now = Date.now()
  const state = storage.loadClaudeActivity()
  // 프로젝트를 오가며 같은 시간에 한 일은 한 제안으로 합친다
  const segments = mergeSegments(activity.flatMap(p => buildSegments(p, now)))
    .filter(s => s.date >= fromDay && !isHandled(state.handled, s.id))
  const unnamed = segments.filter(s => !state.names[s.id])
  if (unnamed.length) {
    const got = await summarizeSegments(unnamed)
    const cur = storage.loadClaudeActivity()
    if (got.size) storage.saveClaudeActivity({ ...cur, names: pruneActivity({ ...cur.names, ...Object.fromEntries(got) }) })
  }
  const latest = storage.loadClaudeActivity()  // 요약하는 사이 설정을 끄거나 확정했을 수 있다
  if (!latest.enabled) return []
  return segments
    .filter(s => !isHandled(latest.handled, s.id))
    .map(s => ({ id: s.id, date: s.date, start: s.start, end: s.end, name: latest.names[s.id] ?? s.label, project: s.label }))
}

// 합친 제안의 id 는 프로젝트 구간 id 들을 '+' 로 이은 것 — 확정·무시는 구간마다 적어 두고, 모든 구간이 처리된 제안만 감춘다.
// (나중에 새 구간이 겹쳐 붙어 id 가 바뀌어도 이미 무시한 것만 다시 뜨지 않는다)
const memberIds = (id: string) => id.split('+')
const isHandled = (handled: Record<string, unknown>, id: string) => memberIds(id).every(m => handled[m])

// 구간 id 끝의 시작 시각(ms)으로 오래된 기록을 지운다
function pruneActivity<T>(rec: Record<string, T>): Record<string, T> {
  const cutoff = daysAgoStart(ACTIVITY_KEEP_DAYS)
  return Object.fromEntries(Object.entries(rec).filter(([id]) => Number(id.slice(id.lastIndexOf('@') + 1)) >= cutoff))
}

export function registerClaudeUsageIpc(): void {
  ipcMain.handle('claudeUsage:load', async () => (await scanTranscripts()).usage)

  let proposing: Promise<ActivityProposal[]> | null = null
  ipcMain.handle('activity:load', () => {
    proposing ??= loadProposals().finally(() => { proposing = null })
    return proposing
  })
  ipcMain.handle('activity:get-enabled', () => storage.loadClaudeActivity().enabled)
  ipcMain.handle('activity:set-enabled', (_, enabled: boolean) => {
    const st = storage.loadClaudeActivity()
    // 끄면 요약해 둔 이름도 지운다 (사용자가 보낸 글에서 나온 것이므로). 확정·무시한 기록은 남긴다
    storage.saveClaudeActivity({ ...st, enabled: !!enabled, names: enabled ? st.names : {} })
    broadcast('data:changed', 'activity')
    return !!enabled
  })
  // 확정(할 일로 추가한 뒤)·무시 — 다시 띄우지 않는다
  ipcMain.handle('activity:resolve', (_, id: string, action: 'accepted' | 'dismissed') => {
    if (typeof id !== 'string' || (action !== 'accepted' && action !== 'dismissed')) return
    const st = storage.loadClaudeActivity()
    storage.saveClaudeActivity({
      ...st,
      names: pruneActivity(st.names),
      handled: pruneActivity({ ...st.handled, ...Object.fromEntries(memberIds(id).map(m => [m, action])) }),
    })
  })
}
