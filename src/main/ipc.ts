import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { storage, viewFolder, setViewFolder, watchViewFolder } from './storage'
import { mergeUsage, scanClaudeUsage, ScanResult } from './claudeUsage'
import { buildSegments, liveActivity, LiveActivity, localDay, mergeSegments } from './claudeActivity'
import { summarizeSegments } from './claudeSummary'
import { setTrayTooltip } from './tray'

// 설정·상태가 바뀌면 열려 있는 화면에 알린다
function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(channel, payload)
}

export function registerStorageIpc(): void {
  const handlers: Array<[string, (data: any) => unknown]> = [
    ['todos:load',    () => storage.loadTodos()],
    ['todos:save',    (data) => storage.saveTodos(data)],
    ['notes:load',    () => storage.loadNotes()],
    ['notes:save',    (data) => storage.saveNotes(data)],
    ['journals:load', () => storage.loadJournals()],
    ['journals:save', (data) => storage.saveJournals(data)],
    ['planner:load',  () => storage.loadPlanner()],
    ['planner:save',  (data) => storage.savePlanner(data)],
    ['wiki:load',     () => storage.loadWiki()],
    ['wiki:save',     (data) => storage.saveWiki(data)],
    ['colors:load',   () => storage.loadColors()],
    ['colors:save',   (data) => storage.saveColors(data)],
  ]
  for (const [channel, fn] of handlers) {
    ipcMain.handle(channel, (_, data) => fn(data))
  }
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
      detail: '일정·할 일, 메모, 노트, 일기, 플래너가 모두 삭제됩니다. 이 작업은 되돌릴 수 없어요.\n(창 위치와 설정은 유지됩니다.)',
    })
    if (response !== 1) return false
    storage.clearAllRecords()
    return true
  })
}

// 보기 전용 — 다른 PC 의 기록 폴더를 골라 읽기만 한다. 켜고 끌 때는 앱을 다시 켠다.
export function registerViewIpc(): void {
  ipcMain.on('view:get', (event) => { event.returnValue = viewFolder })
  const restart = () => { app.relaunch(); app.quit() }
  ipcMain.handle('view:choose', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)!
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: '다른 PC의 MARS 기록 폴더',
      properties: ['openDirectory'],
    })
    if (!filePaths[0]) return
    setViewFolder(filePaths[0])
    restart()
  })
  ipcMain.handle('view:clear', () => {
    setViewFolder(null)
    restart()
  })
  watchViewFolder(() => broadcast('data:changed', 'records'))
}

const DEFAULT_ACTIVITY_DAYS = 7 // 오늘 포함 며칠 전까지의 구간을 제안하나 (설정에서 바꿀 수 있다)
const ACTIVITY_KEEP_DAYS = 30   // 이름·확정/무시 기록을 얼마나 두나 — 제안 기간은 이보다 길 수 없다 (무시한 것이 다시 뜨므로)
const LIVE_POLL_MS = 60_000     // 지금 작업 중인지 다시 보는 간격

const validDays = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= ACTIVITY_KEEP_DAYS
function activityDays(): number {
  const { days } = storage.loadClaudeActivity()
  return validDays(days) ? days : DEFAULT_ACTIVITY_DAYS
}

function daysAgoStart(n: number): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d.getTime()
}

// 대화 기록 읽기 — 토큰 사용량을 쌓아 둔 기록에 합치고, 제안 기능을 켰으면 같은 읽기에서 활동도 모은다.
// 읽는 중에 또 부르면 같은 결과를 기다린다. 필요한 활동 구간이 지금 읽기에 없으면 끝난 뒤 한 번 더 읽는다.
let scanning: { since: number | undefined; p: Promise<ScanResult> } | null = null
function scanTranscripts(): Promise<ScanResult> {
  const since = storage.loadClaudeActivity().enabled ? daysAgoStart(activityDays()) : undefined
  if (scanning && (since === undefined || (scanning.since !== undefined && scanning.since <= since))) return scanning.p
  const p: Promise<ScanResult> = (scanning?.p.catch(() => null) ?? Promise.resolve())
    .then(() => {
      const stored = storage.loadClaudeUsage()
      return scanClaudeUsage(stored, since)
        .then(fresh => {
          const usage = mergeUsage(stored, fresh.usage)
          storage.saveClaudeUsage(usage)
          return { ...fresh, usage }
        })
    })
    .finally(() => { if (scanning?.p === p) scanning = null })
  scanning = { since, p }
  return p
}

export type ActivityProposal = { id: string; date: string; start: string; end: string; name: string; project: string }

// 확정·무시하지 않은 최근 구간 — 이름이 없는 구간은 claude 로 요약해 저장해 둔다
async function loadProposals(): Promise<ActivityProposal[]> {
  if (!storage.loadClaudeActivity().enabled) return []
  const { activity } = await scanTranscripts()
  if (!activity) return []
  const fromDay = localDay(daysAgoStart(activityDays()))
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

// 지금 Claude Code 로 작업 중인 구간 — 제안 기능을 켰을 때만 본다 (같은 대화 기록 읽기를 쓴다)
async function loadLive(): Promise<LiveActivity | null> {
  if (!storage.loadClaudeActivity().enabled) return null
  const { activity } = await scanTranscripts()
  return activity ? liveActivity(activity, Date.now()) : null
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
  // 지금 작업 중 — 1분마다 다시 보고, 바뀌면 열린 화면과 트레이에 알린다. 보여 주기만 하고 기록으로 남기지 않는다
  let live: LiveActivity | null = null
  const refreshLive = async () => {
    const next = await loadLive().catch(() => null)
    if (next?.startMs === live?.startMs && next?.project === live?.project) return
    live = next
    setTrayTooltip(live ? `MARS — Claude 작업 중 · ${live.project} (${live.start}~)` : 'MARS')
    broadcast('activity:live', live)
  }
  ipcMain.handle('activity:live', () => live)
  refreshLive()
  setInterval(refreshLive, LIVE_POLL_MS)

  ipcMain.handle('activity:get-enabled', () => storage.loadClaudeActivity().enabled)
  ipcMain.handle('activity:set-enabled', (_, enabled: boolean) => {
    const st = storage.loadClaudeActivity()
    // 끄면 요약해 둔 이름도 지운다 (사용자가 보낸 글에서 나온 것이므로). 확정·무시한 기록은 남긴다
    storage.saveClaudeActivity({ ...st, enabled: !!enabled, names: enabled ? st.names : {} })
    broadcast('data:changed', 'activity')
    refreshLive()
    return !!enabled
  })
  ipcMain.handle('activity:get-days', () => activityDays())
  ipcMain.handle('activity:set-days', (_, days: unknown) => {
    if (validDays(days)) {
      storage.saveClaudeActivity({ ...storage.loadClaudeActivity(), days })
      broadcast('data:changed', 'activity')
    }
    return activityDays()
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
