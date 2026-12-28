import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { basename } from 'path'
import { backups, storage, dataDir, flushRecords, getSettings, onCorruptRecord, onSaveFailing, saveFailing, setViewFolder, viewFolder, watchViewFolder } from './storage'
import { onSettingsChange, strings } from './settings'
import { MAX_ACTIVITY_DAYS } from '../shared/settings'
import { mergeUsage, scanClaudeUsage, ScanResult } from './claudeUsage'
import { GAP_MS, joinNames, liveActivity, localDay, mergeSegments, NamedPart, openSegments, ProjectActivity, REPEAT_SCAN_DAYS, Segment, segmentNames, SegmentPart } from './claudeActivity'
import type { ActivityProposal, LiveActivity } from '../shared/claude'
import { commitSubject, remoteUrls } from './gitSubject'
import { createGithub } from './github'
import { githubRepo, GithubSegment, githubSegments } from './githubActivity'
import { setTrayTooltip } from './tray'
import { notify, startReminders } from './notify'

// 기록·상태가 바뀌면 열려 있는 화면에 알린다.
// 목록처럼 읽어서 가공해야 하는 것은 바뀌었다고만 알리고(data:changed) 화면이 다시 받게 한다 — 목록을 만드는 곳을 하나로 둔다.
// 지금 작업 중·저장 실패처럼 작고 바로 보여야 하는 것은 새 내용을 그대로 보낸다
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
    ['wiki:load',     () => storage.loadWiki()],
    ['wiki:save',     (data) => storage.saveWiki(data)],
    ['roadmap:load',  () => storage.loadRoadmap()],
    ['roadmap:save',  (data) => storage.saveRoadmap(data)],
    ['board:load',    () => storage.loadBoard()],
    ['board:save',    (data) => storage.saveBoard(data)],
    ['photo:load',    (name) => storage.loadPhoto(name)],
  ]
  for (const [channel, fn] of handlers) {
    ipcMain.handle(channel, (_, data) => fn(data))
  }
  ipcMain.on('photo:add', (event, items, photos) => {
    try {
      storage.addPhotos(items, photos)
      event.returnValue = true
    } catch (err) {
      console.error('[board] photo registration failed', err)
      event.returnValue = false
    }
  })
  ipcMain.handle('data:save-failing', () => saveFailing())
  ipcMain.on('data:flush', event => {
    event.returnValue = flushRecords()
  })
  onSaveFailing(failing => broadcast('data:save-failing', failing))
  // 깨진 기록 파일은 옆으로 치워 두고 새로 시작한다 — 어디에 남겼는지 알린다
  onCorruptRecord((path, backup) => {
    const L = strings().main
    dialog.showMessageBox({ type: 'warning', title: L.corruptTitle, message: L.corruptMessage(basename(path)), detail: L.corruptDetail(backup) })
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
  // 기록이 저장된 폴더를 탐색기로 연다
  ipcMain.handle('data:open-folder', async () => { await shell.openPath(dataDir) })

  ipcMain.handle('backup:list', () => backups.list())
  // 고른 백업으로 되돌린다 — 되돌렸으면 true (화면이 다시 읽는다)
  ipcMain.handle('backup:restore', async (event, name: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)!
    const L = strings().main
    let records: ReturnType<typeof backups.read>
    try { records = backups.read(name) } catch (err) {
      console.error('[backup] read failed', err)
      await dialog.showMessageBox(win, { type: 'warning', title: L.restoreTitle, message: L.restoreFailed })
      return false
    }
    if (!records) return false
    const count = (file: string) => records[file]?.length ?? 0
    const goals = (records['roadmap.json'] ?? []).reduce<number>((n, r) => n + ((r as { goals?: unknown[] })?.goals?.length ?? 0), 0)
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      buttons: [L.clearCancel, L.restoreConfirm],
      defaultId: 0,
      cancelId: 0,
      title: L.restoreTitle,
      message: L.restoreMessage(name.slice(0, 10)),
      detail: L.restoreDetail(count('todos.json'), count('notes.json'), count('wiki.json'), count('journals.json'), goals),
    })
    if (response !== 1) return false
    try {
      backups.restore(records)
      return true
    } catch (err) {
      console.error('[backup] restore failed', err)
      await dialog.showMessageBox(win, { type: 'warning', title: L.restoreTitle, message: L.restoreFailed })
      return false
    }
  })

  ipcMain.handle('data:clear-all', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const L = strings().main
    const { response } = await dialog.showMessageBox(win!, {
      type: 'warning',
      buttons: [L.clearCancel, L.clearConfirm],
      defaultId: 0,
      cancelId: 0,
      title: L.clearTitle,
      message: L.clearMessage,
      detail: L.clearDetail,
    })
    if (response !== 1) return false
    let cleaned
    try {
      cleaned = storage.clearAllRecords()
      usageCleared++
    } catch (err) {
      console.error('[storage] clear failed', err)
      await dialog.showMessageBox(win!, { type: 'warning', title: L.clearTitle, message: L.clearFailed })
      return false
    }
    if (!cleaned) await dialog.showMessageBox(win!, { type: 'warning', title: L.clearTitle, message: L.cleanupPending })
    return true
  })
}

// 보기 전용 — 다른 PC 의 기록 폴더를 골라 읽기만 한다. 켜고 끌 때는 앱을 다시 켠다.
export function registerViewIpc(): void {
  const switchFolder = (folder: string | null) => {
    try { setViewFolder(folder) } catch (err) {
      console.error('[storage] folder switch failed', err)
      dialog.showErrorBox('MARS', strings().main.switchFailed)
      return
    }
    app.relaunch()
    app.quit()
  }
  ipcMain.handle('view:choose', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)!
    const { filePaths } = await dialog.showOpenDialog(win, {
      title: strings().main.chooseFolderTitle,
      properties: ['openDirectory'],
    })
    if (!filePaths[0]) return
    switchFolder(filePaths[0])
  })
  ipcMain.handle('view:clear', () => {
    switchFolder(null)
  })
  watchViewFolder(() => broadcast('data:changed', 'records'))
}

// 확정/무시 기록을 얼마나 두나 — 제안 기간(설정의 activityDays)은 이보다 길 수 없다 (무시한 것이 다시 뜨므로)
const ACTIVITY_KEEP_DAYS = MAX_ACTIVITY_DAYS
// 창이 떠 있는 동안 대화 기록을 저절로 다시 보는 간격 — 지금 작업 중을 고치고, 작업이 끝나 제안할 구간이 생겼으면 화면이 제안을 다시 받게 한다.
// 볼 때마다 기록 폴더의 파일 목록을 훑지만, 다시 읽는 것은 그 사이 바뀐 파일뿐이다
const POLL_MS = 5 * 60_000

const activityOn = (): boolean => getSettings().activityEnabled
const usageOn = (): boolean => getSettings().usageEnabled
const notifyOn = (): boolean => activityOn() && getSettings().activityNotify
// GitHub 도 보나 — 제안을 켰을 때만. 보기 전용이면 제안하지 않으므로 접속하지 않는다
const githubOn = (): boolean => activityOn() && getSettings().githubEnabled && !viewFolder
const activityDays = (): number => getSettings().activityDays  // 오늘 포함 며칠 전까지의 구간을 제안하나

function daysAgoStart(n: number): number {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - n)
  return d.getTime()
}

// 대화 기록 읽기 — 토큰 사용량 표시를 켰으면 쌓아 둔 기록에 합치고, 제안 기능을 켰으면 같은 읽기에서 활동도 모은다.
// 둘 다 껐으면 아무 파일도 읽지 않는다.
// 읽는 중에 또 부르면 같은 결과를 기다린다. 필요한 활동 구간이 지금 읽기에 없으면 끝난 뒤 한 번 더 읽는다.
// 활동은 제안 기간보다 짧아도 REPEAT_SCAN_DAYS 만큼은 읽는다 — 되풀이되는 지시문을 찾으려고. 제안은 제안 기간 것만 낸다 (pendingSegments)
let scanning: { since: number | undefined; usage: boolean; p: Promise<ScanResult> } | null = null
let usageCleared = 0  // '모든 기록 지우기'를 한 횟수 — 읽는 사이 지웠으면 지우기 전 값을 다시 쌓지 않는다
function scanTranscripts(): Promise<ScanResult> {
  const since = activityOn() ? daysAgoStart(Math.max(activityDays(), REPEAT_SCAN_DAYS)) : undefined
  const withUsage = usageOn()
  if (scanning && scanning.usage === withUsage
    && (since === undefined || (scanning.since !== undefined && scanning.since <= since))) return scanning.p
  const p: Promise<ScanResult> = (scanning?.p.catch(() => null) ?? Promise.resolve())
    .then(() => {
      const stored = withUsage ? storage.loadClaudeUsage() : null
      const cleared = usageCleared
      return scanClaudeUsage(stored, since)
        .then(fresh => {
          // 읽는 사이 표시를 껐거나 기록을 지웠으면 다시 쌓지 않는다
          if (!stored || !usageOn() || cleared !== usageCleared) return { ...fresh, usage: {} }
          const usage = mergeUsage(stored, fresh.usage)
          // 달라졌을 때만 쓴다 (작업 중 확인으로 자주 불린다)
          if (JSON.stringify(usage) !== JSON.stringify(stored)) storage.saveClaudeUsage(usage)
          return { ...fresh, usage }
        })
    })
    .finally(() => { if (scanning?.p === p) scanning = null })
  scanning = { since, usage: withUsage, p }
  return p
}

// 제목이 없는 세션은 그 시간에 작업 폴더에서 만든 커밋 제목을 찾아 본다 — 한 번 찾은 것은 앱이 켜져 있는 동안 기억한다
const commitCache = new Map<string, string | null>()
async function proposalNames(s: Segment): Promise<NamedPart[]> {
  const commits = new Map<SegmentPart, string | null>()
  for (const p of s.parts) {
    if (p.customTitle || p.aiTitle || !p.cwd) continue
    const key = `${p.cwd}@${p.startMs}-${p.endMs}`
    if (!commitCache.has(key)) {
      if (commitCache.size > 1000) commitCache.clear()
      commitCache.set(key, await commitSubject(p.cwd, p.startMs, p.endMs))
    }
    commits.set(p, commitCache.get(key) ?? null)
  }
  return segmentNames(s, p => commits.get(p))
}

// 제안할 구간 — 끝났고, 확정·무시하지 않았고, 기간 안의 것. 겹치는 시간에 한 일도 프로젝트마다 따로 낸다
function pendingSegments(activity: ProjectActivity[]): Segment[] {
  const fromDay = localDay(daysAgoStart(activityDays()))
  return openSegments(activity, Date.now(), storage.loadClaudeActivity().handled).filter(s => s.date >= fromDay)
}

// GitHub 은 이보다 자주 다시 읽지 않는다 — 저절로 볼 때는 띄엄띄엄, 켜거나 새로 받기를 눌렀을 때는 바로
const GITHUB_POLL_MS = 15 * 60_000
const GITHUB_LOAD_MS = 60_000
const github = createGithub(githubOn, undefined, status => {
  if (status.status !== 'ok') {
    repoCache.clear()
    proposed?.clear()
  }
  broadcast('github:status', status)
})
const refreshGithub = (maxAge: number): Promise<void> => github.refresh(daysAgoStart(activityDays()), maxAge)

// 작업 폴더가 어느 GitHub 저장소의 것인가 — 같은 일을 두 번 제안하지 않으려고 본다. 앱이 켜져 있는 동안 기억한다
const repoCache = new Map<string, string[]>()
async function reposAt(cwd: string): Promise<string[]> {
  let repos = repoCache.get(cwd)
  if (!repos) {
    repos = (await remoteUrls(cwd)).flatMap(url => githubRepo(url) ?? [])
    if (githubOn() && github.status().status === 'ok') repoCache.set(cwd, repos)
  }
  return repos
}

// GitHub 에서 어림한 구간 — 확정·무시하지 않았고, 이 컴퓨터의 대화 기록에 없는 것
async function pendingGithub(activity: ProjectActivity[]): Promise<GithubSegment[]> {
  const pulls = github.pulls()
  const login = github.status().login
  if (!githubOn() || github.status().status !== 'ok' || !pulls.length || !login) return []
  const repos = new Map<ProjectActivity, string[]>()
  for (const p of activity) {
    const cwds = new Set(Object.values(p.sessions ?? {}).flatMap(s => s.cwd ?? []))
    const found: string[] = []
    for (const cwd of cwds) found.push(...await reposAt(cwd))
    repos.set(p, found)
  }
  if (!githubOn() || github.pulls() !== pulls) return []  // 조회 중 계정 또는 인증 상태가 바뀌었다
  const fromDay = localDay(daysAgoStart(activityDays()))
  return githubSegments(pulls, login, Date.now(), storage.loadClaudeActivity().handled, activity, p => repos.get(p) ?? [])
    .filter(s => s.date >= fromDay)
}

// 합친 구간의 id 는 구간 id 들을 '+' 로 이은 것이다 (mergeSegments). 폴더 이름에도 '+' 가 있을 수 있어
// 구간 id 의 끝(@시작 시각) 뒤에서만 나눈다. 확정·무시는 구간마다 적고, 제안이 달라졌는지도 구간으로 견준다
const memberIds = (id: string) => id.split(/(?<=@\d+)\+/)
const memberSet = (segments: { id: string }[]) => new Set(segments.flatMap(s => memberIds(s.id)))
const sameSet = (a: Set<string>, b: Set<string>) => a.size === b.size && [...a].every(x => b.has(x))
// 화면에 넘긴 제안의 구간들 — 저절로 다시 볼 때 제안할 구간이 달라졌는지 견준다.
// 확정·무시한 구간은 여기서도 빼 둔다: 처리만 하고 새 구간이 없으면 다시 받게 하지 않는다
// null 이면 화면이 아직 제안을 받은 적이 없다 (보기 전용 등) — 다시 받으라고 알리지 않는다
let proposed: Set<string> | null = null

// 확정·무시하지 않은 최근 구간. 이름은 이 컴퓨터에서 정한다 (segmentName) — 밖으로 보내는 것이 없다.
// GitHub 은 읽어 둔 것만 쓴다 — 접속을 기다리지 않고, 새로 읽으면 화면이 다시 받게 한다 (registerClaudeUsageIpc)
async function loadProposals(): Promise<ActivityProposal[]> {
  if (!activityOn()) return []
  const { activity } = await scanTranscripts()
  if (!activity) { proposed = new Set(); return [] }  // 기록을 못 읽었음 — 나중에 읽히면 다시 받게
  const segments = pendingSegments(activity)
  const names = new Map<string, NamedPart[]>()
  for (const s of segments) names.set(s.id, await proposalNames(s))
  const account = github.status()
  const estimated = await pendingGithub(activity)
  const latest = storage.loadClaudeActivity()  // 이름을 찾는 사이 설정을 끄거나 확정했을 수 있다
  if (!activityOn()) return []
  // 이름을 찾는 사이 구간을 하나라도 확정·무시한 제안은 거른다 — 처리한 시간을 다시 제안하지 않게.
  // 거른 제안에 남은 구간은 proposed 에 없으므로 다음에 저절로 다시 볼 때 새로 제안된다
  const isOpen = (s: { id: string }) => !memberIds(s.id).some(m => latest.handled[m])
  const open = segments.filter(isOpen)
  const openGithub = githubOn() && github.status() === account && account.status === 'ok' ? estimated.filter(isOpen) : []
  proposed = memberSet([...open, ...openGithub])
  return [
    ...open.map(s => toProposal(s, names.get(s.id)!)),
    ...openGithub.map(s => ({ ...toProposal(s, s.names), estimated: true })),
  ]
}

function toProposal(s: Omit<Segment, 'parts'>, named: NamedPart[]): ActivityProposal {
  const parts = named.map(({ name, project, url }) => (url ? { name, project, url } : { name, project }))
  return { id: s.id, date: s.date, start: s.start, end: s.end, name: joinNames(named, strings().main.proposalMore), project: s.label, parts }
}

// 지금 Claude Code 로 작업 중인 구간 — 제안 기능을 켰을 때만 본다 (같은 대화 기록 읽기를 쓴다)
async function loadLive(): Promise<LiveActivity | null> {
  if (!activityOn()) return null
  const { activity } = await scanTranscripts()
  return activity ? liveActivity(activity, Date.now()) : null
}

// 구간 id 끝의 시작 시각(ms)으로 오래된 기록을 지운다
function pruneActivity<T>(rec: Record<string, T>): Record<string, T> {
  const cutoff = daysAgoStart(ACTIVITY_KEEP_DAYS)
  return Object.fromEntries(Object.entries(rec).filter(([id]) => Number(id.slice(id.lastIndexOf('@') + 1)) >= cutoff))
}

// 방금 끝난 것만 알린다 — 그보다 앞서 끝난 구간은 앱을 켜거나 제안 기간을 늘려 새로 보인 것이다.
// 구간은 마지막 활동에서 GAP_MS 가 지나야 끝난 것으로 보므로, 거기에 다시 보는 간격 두 번만큼 여유를 둔다
const JUST_ENDED_MS = GAP_MS + 2 * POLL_MS
const announced = new Set<string>()  // 이미 알린 구간
async function announceEnded(segments: Segment[], show: (channel: string, payload: unknown) => void): Promise<void> {
  const L = strings()
  // 함께 이어진 작업은 알림 하나로 — 확정하면 프로젝트마다 블록을 남긴다
  for (const s of mergeSegments(segments)) {
    const ids = memberIds(s.id)
    if (Date.now() - s.endMs > JUST_ENDED_MS || ids.every(m => announced.has(m))) continue
    ids.forEach(m => announced.add(m))
    const all = toProposal(s, await proposalNames(s))
    const proposals: ActivityProposal[] = []
    for (const m of segments.filter(m => ids.includes(m.id))) proposals.push(toProposal(m, await proposalNames(m)))
    if (!notifyOn()) return
    notify({
      title: L.main.workEnded,
      body: `${all.name} · ${L.date.duration(Math.round((s.endMs - s.startMs) / 60_000))}`,
      onClick: () => show('open:proposal', proposals[0]),
      action: {
        text: L.proposal.confirm,
        // 그 사이 앱에서 확정·무시했으면 두 번 남기지 않는다. 창은 띄우지 않고 화면이 할 일로 남긴다
        run: () => {
          const { handled } = storage.loadClaudeActivity()
          for (const p of proposals) if (!handled[p.id]) broadcast('proposal:accept', p)
        },
      },
    })
  }
}

// 창을 띄우고 화면에 알린다 — 알림을 눌렀을 때. 숨어 있던 창도 화면은 살아 있어 바로 받는다
const opener = (showWindow: () => void) => (channel: string, payload: unknown): void => {
  showWindow()
  broadcast(channel, payload)
}

export function registerReminders(showWindow: () => void): void {
  startReminders(id => opener(showWindow)('open:item', id))
}

export function registerClaudeUsageIpc(showWindow: () => void): void {
  // 이전 요약 삭제는 보조 작업이다. 잠겨 있으면 다음 활동 조회에서 재시도한다.
  try { storage.loadClaudeActivity() } catch (err) { console.warn('[activity] cleanup deferred', err) }
  ipcMain.handle('claudeUsage:load', async () => (usageOn() ? (await scanTranscripts()).usage : {}))
  // 대화 기록을 제대로 읽고 있나 — 설정 화면이 열릴 때 묻는다
  ipcMain.handle('claudeUsage:health', async () => (await scanTranscripts()).health)

  let proposing: Promise<ActivityProposal[]> | null = null
  ipcMain.handle('activity:load', () => {
    if (!proposing) {
      proposing = loadProposals().finally(() => { proposing = null })
      refreshLive()  // 같은 대화 기록 읽기를 같이 쓴다
      void syncGithub(GITHUB_LOAD_MS).catch(err => console.warn('[activity] sync failed', err))
    }
    return proposing
  })
  // 제안할 구간이 화면에 넘긴 것과 달라졌으면 화면이 제안을 다시 받게 알린다
  const checkPending = async (activity: ProjectActivity[]) => {
    const pending = memberSet([...pendingSegments(activity), ...await pendingGithub(activity)])
    if (!proposing && proposed && !sameSet(pending, proposed)) broadcast('data:changed', 'activity')
  }
  // GitHub 을 다시 읽고, 끝나면 달라진 제안이 있는지 본다
  const syncGithub = async (maxAge: number) => {
    if (!githubOn()) return
    await refreshGithub(maxAge)
    await proposing?.catch(() => {})
    const activity = githubOn() ? (await scanTranscripts().catch(() => null))?.activity : null
    if (activity) await checkPending(activity)
  }
  // GitHub 을 읽고 있나 — 설정 화면이 열려 있을 때 묻는다. 읽는 중이면 끝날 때까지 기다린다
  ipcMain.handle('github:status', async () => {
    await refreshGithub(GITHUB_LOAD_MS)
    return github.status()
  })

  // 지금 작업 중 — 저절로 다시 볼 때와 제안을 새로 받을 때 보고, 바뀌면 열린 화면과 트레이에 알린다. 보여 주기만 하고 기록으로 남기지 않는다
  let live: LiveActivity | null = null
  const setLive = (next: LiveActivity | null) => {
    if (next?.startMs === live?.startMs && next?.project === live?.project) return
    live = next
    setTrayTooltip(live ? strings().main.trayWorking(live.project, live.start) : 'MARS')
    broadcast('activity:live', live)
  }
  const refreshLive = async () => setLive(await loadLive().catch(() => null))
  ipcMain.handle('activity:live', () => live)

  // 저절로 다시 보기 — 한 번 읽어 지금 작업 중을 고치고, 제안할 구간이 화면에 넘긴 것과 달라졌으면
  // (작업이 끝나 새 구간이 생김 등) 화면이 제안을 다시 받게 알린다.
  // 트레이에 숨어 있는 동안은 작업이 끝나면 알리기를 켰을 때만 본다 (껐으면 기록 폴더를 훑지 않는다). 창을 다시 열 때 바로 한 번 본다
  const shown = () => BrowserWindow.getAllWindows().some(w => w.isVisible())
  const poll = async () => {
    if (!shown() && !notifyOn()) return
    if (!activityOn()) return setLive(null)
    const activity = (await scanTranscripts().catch(() => null))?.activity
    if (!activity || !activityOn()) return
    setLive(liveActivity(activity, Date.now()))
    await checkPending(activity)
    // GitHub 에서 어림한 구간은 알리지 않는다 — 끝난 지 한참 뒤에야 안다. 창을 숨긴 동안에는 접속하지도 않는다
    if (shown()) await syncGithub(GITHUB_POLL_MS)
    if (notifyOn() && !viewFolder) await announceEnded(pendingSegments(activity), opener(showWindow))
  }
  refreshLive()
  const check = () => { void poll().catch(err => console.warn('[activity] poll failed', err)) }
  setInterval(check, POLL_MS)
  app.on('browser-window-created', (_, win) => {
    win.on('show', check)
    win.on('hide', () => { if (!notifyOn()) setLive(null) })  // 보지 않는 동안은 알 수 없다 — 트레이에 지난 '작업 중'을 남기지 않는다
  })

  // 설정에서 켜고 끄거나 기간을 바꾸면 — 제안을 다시 받게 알린다
  onSettingsChange((next, prev) => {
    const toggled = next.activityEnabled !== prev.activityEnabled
    // 껐으면 GitHub 에서 읽어 둔 것을 버리고, 더 접속하지 않는다
    if (!githubOn() && (prev.githubEnabled || toggled)) github.clear()
    if (!toggled && next.activityDays === prev.activityDays && next.githubEnabled === prev.githubEnabled) return
    // 끄면 찾아 둔 커밋 제목도 버린다. 확정·무시한 기록은 남긴다 (다시 켰을 때 같은 제안이 또 뜨지 않게)
    if (toggled && !next.activityEnabled) commitCache.clear()
    broadcast('data:changed', 'activity')
    if (toggled) refreshLive()
  })
  // 알림과 패널에서 같은 제안을 잇달아 확정해도 한 번만 쓴다.
  ipcMain.on('activity:accept', (event, id: string, block: unknown) => {
    let saved = false
    try {
      if (!viewFolder && activityOn() && typeof id === 'string' && id) {
        const ids = memberIds(id)
        const { handled } = storage.loadClaudeActivity()
        if (!ids.some(m => handled[m])) {
          storage.acceptProposal(block, pruneActivity({ ...handled, ...Object.fromEntries(ids.map(m => [m, 'accepted'])) }))
          ids.forEach(m => proposed?.delete(m))
          saved = true
        }
      }
    } catch (err) { console.error('[activity] accept failed', err) }
    event.returnValue = saved
  })
  ipcMain.handle('activity:dismiss', (_, id: string) => {
    if (viewFolder || typeof id !== 'string') return
    const ids = memberIds(id)
    ids.forEach(m => proposed?.delete(m))
    const st = storage.loadClaudeActivity()
    storage.saveClaudeActivity({
      handled: pruneActivity({ ...st.handled, ...Object.fromEntries(ids.map(m => [m, 'dismissed'])) }),
    })
  })
}
