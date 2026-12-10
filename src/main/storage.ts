import { app } from 'electron'
import { join } from 'path'
import fs from 'fs'
import type { UsageByDay } from './claudeUsage'
import { Settings, sanitizeSettings, settingsFromLegacy } from '../shared/settings'

// 앱 이름이 바뀌어도 데이터 경로는 고정
const dataDir = join(app.getPath('appData'), 'mars-widget', 'data')

function readFile(path: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(path, 'utf-8'))
  } catch {
    return undefined
  }
}

// 설정 — 켤 때 한 번 읽어 메모리에 두고, 바꿀 때만 쓴다 (이 앱만 쓰는 파일이라 다시 읽을 일이 없다)
const settingsPath = join(dataDir, 'settings.json')
function readSettings(): Settings {
  const raw = readFile(settingsPath)
  if ((raw as { version?: unknown } | undefined)?.version === 1) return sanitizeSettings(raw)
  // 처음 — 항목마다 따로 두던 예전 파일에서 옮기고, 잘 써졌으면 예전 파일을 지운다
  const legacy = { theme: join(dataDir, 'theme.json'), colors: join(dataDir, 'colors.json'), view: join(dataDir, 'view.json') }
  const next = settingsFromLegacy({
    theme: readFile(legacy.theme),
    colors: readFile(legacy.colors),
    view: readFile(legacy.view),
    activity: readFile(join(dataDir, 'claude-activity.json')),
  })
  fs.mkdirSync(dataDir, { recursive: true })
  syncWriteNow(settingsPath, next)
  if (fs.existsSync(settingsPath)) for (const p of Object.values(legacy)) fs.rmSync(p, { force: true })
  return next
}
let settings = readSettings()
export const getSettings = (): Settings => settings
export function saveSettings(next: Settings): void {
  settings = next
  scheduleWrite(settingsPath, next)
}

// 보기 전용 — 다른 PC 의 기록 폴더(폴더 동기화 도구가 받아 온 것)를 읽기만 한다.
// 바꾸면 앱을 다시 켠다 (그래서 켤 때의 값으로 기록 폴더를 정한다).
export const viewFolder = settings.viewFolder
const recordDir = viewFolder ?? dataDir

const paths = {
  todos:       join(recordDir, 'todos.json'),
  notes:       join(recordDir, 'notes.json'),
  journals:    join(recordDir, 'journals.json'),
  planner:     join(recordDir, 'planner.json'),
  wiki:        join(recordDir, 'wiki.json'),
  windowState: join(dataDir, 'window-state.json'),
  claudeUsage: join(dataDir, 'claude-usage.json'),
  claudeActivity: join(dataDir, 'claude-activity.json'),
}

// '코딩 작업 제안'의 기록 — 이 기기에만 둔다 (켜고 끄기·기간은 설정에 있다)
export type ClaudeActivityState = {
  handled: Record<string, 'accepted' | 'dismissed'> // 확정하거나 무시한 구간 — 다시 띄우지 않는다
}

export type WindowState = {
  width: number
  height: number
  x?: number
  y?: number
}

// 경로별 대기 중인 쓰기. 디스크 I/O를 디바운스하면서 메모리 캐시 역할도 겸한다.
type Pending = { data: unknown; timer: NodeJS.Timeout }
const pendingWrites = new Map<string, Pending>()
const DEBOUNCE_MS = 150

function syncWriteNow(path: string, data: unknown): void {
  const tmp = path + '.tmp'
  try {
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf-8')
    fs.renameSync(tmp, path)
  } catch (err) {
    console.error('[storage] sync write failed', path, err)
    try { fs.unlinkSync(tmp) } catch { /* ignore */ }
  }
}

async function asyncWriteNow(path: string, data: unknown): Promise<void> {
  const tmp = path + '.tmp'
  try {
    await fs.promises.writeFile(tmp, JSON.stringify(data), 'utf-8')
    await fs.promises.rename(tmp, path)
  } catch (err) {
    console.error('[storage] async write failed', path, err)
    try { await fs.promises.unlink(tmp) } catch { /* ignore */ }
  }
}

function scheduleWrite(path: string, data: unknown): void {
  const existing = pendingWrites.get(path)
  if (existing) clearTimeout(existing.timer)
  const timer = setTimeout(() => {
    pendingWrites.delete(path)
    asyncWriteNow(path, data)
  }, DEBOUNCE_MS)
  pendingWrites.set(path, { data, timer })
}

function readJson<T>(path: string, fallback: T): T {
  // 대기 중인 쓰기가 있으면 그 쪽이 최신. 디스크엔 아직 반영 안 됐을 수 있음.
  const pending = pendingWrites.get(path)
  if (pending) return pending.data as T
  return (readFile(path) as T | undefined) ?? fallback
}

// 앱 종료 전 대기 중인 쓰기를 모두 flush. 종료 시엔 sync로 끝내서 보장.
export function flushPendingWritesSync(): void {
  if (pendingWrites.size === 0) return
  for (const [path, { data, timer }] of pendingWrites) {
    clearTimeout(timer)
    syncWriteNow(path, data)
  }
  pendingWrites.clear()
}

let initialized = false
export function initStorage(): void {
  if (initialized) return
  fs.mkdirSync(dataDir, { recursive: true })
  initialized = true
}

function defineJsonStore<T>(path: string, fallback: T) {
  return {
    load: (): T => { initStorage(); return readJson<T>(path, fallback) },
    save: (data: T): void => { initStorage(); scheduleWrite(path, data) },
  }
}

// 기록(할 일·메모·일기·플래너·노트) — 보기 전용이면 읽기만 하고 쓰지 않는다
function defineRecordStore<T = unknown[]>(path: string, fallback = [] as T) {
  const store = defineJsonStore<T>(path, fallback)
  return viewFolder ? { ...store, save: () => {} } : store
}

const todosStore    = defineRecordStore(paths.todos)
const notesStore    = defineRecordStore(paths.notes)
const journalsStore = defineRecordStore(paths.journals)
const plannerStore  = defineRecordStore<unknown>(paths.planner, {})  // 날짜 → 그날 칠한 칸·메모
const wikiStore     = defineRecordStore(paths.wiki)
const windowStore   = defineJsonStore<WindowState | null>(paths.windowState, null)
const claudeUsageStore = defineJsonStore<UsageByDay>(paths.claudeUsage, {})
const claudeActivityStore = defineJsonStore<Partial<ClaudeActivityState>>(paths.claudeActivity, {})

// 보기 전용 폴더를 정한다 (null 이면 끈다). 바로 써 두고, 부른 쪽이 앱을 다시 켠다.
export function setViewFolder(folder: string | null): void {
  saveSettings({ ...settings, viewFolder: folder })
  flushPendingWritesSync()
}

// 보기 전용일 때 폴더의 기록 파일이 바뀌면 알린다 (동기화 도구가 임시 파일을 거쳐 바꾸므로 잠깐 모았다가 한 번)
export function watchViewFolder(onChange: () => void): void {
  if (!viewFolder) return
  let timer: NodeJS.Timeout | undefined
  try {
    fs.watch(viewFolder, () => {
      clearTimeout(timer)
      timer = setTimeout(onChange, 300)
    })
  } catch (err) {
    console.error('[storage] watch failed', viewFolder, err)
  }
}

export const storage = {
  loadTodos:    () => todosStore.load(),
  saveTodos:    (data: unknown[]) => todosStore.save(data),
  loadNotes:    () => notesStore.load(),
  saveNotes:    (data: unknown[]) => notesStore.save(data),
  loadJournals: () => journalsStore.load(),
  saveJournals: (data: unknown[]) => journalsStore.save(data),
  loadPlanner:  () => plannerStore.load(),
  savePlanner:  (data: unknown) => plannerStore.save(data),
  loadWiki:     () => wikiStore.load(),
  saveWiki:     (data: unknown[]) => wikiStore.save(data),
  loadWindowState: () => windowStore.load(),
  saveWindowState: (data: WindowState) => windowStore.save(data),
  loadClaudeUsage: () => claudeUsageStore.load(),
  saveClaudeUsage: (data: UsageByDay) => claudeUsageStore.save(data),
  // 예전 파일에 남은 enabled·days(설정으로 옮겼다)는 버린다.
  // names(예전에 요약해 둔 이름 — 사용자가 보낸 글에서 나온 것)는 이제 두지 않으므로, 남아 있으면 파일에서도 바로 지운다
  loadClaudeActivity: (): ClaudeActivityState => {
    const raw = claudeActivityStore.load()
    const state = { handled: raw.handled ?? {} }
    if ('names' in raw) claudeActivityStore.save(state)
    return state
  },
  saveClaudeActivity: (data: ClaudeActivityState) => claudeActivityStore.save(data),
  // 창 위치·설정을 제외한 모든 로컬 기록 삭제
  clearAllRecords: () => {
    if (viewFolder) return
    initStorage()
    for (const p of [paths.todos, paths.notes, paths.journals, paths.wiki]) scheduleWrite(p, [])
    scheduleWrite(paths.planner, {})
    // 없앤 기능들의 예전 기록은 파일째 지운다
    for (const name of ['next-todos.json', 'inbox.json', 'period-notes.json']) {
      fs.rmSync(join(dataDir, name), { force: true })
    }
    // 코딩 작업 제안의 확정/무시 기록, 쌓아 둔 날짜별 토큰 사용량도 지운다
    scheduleWrite(paths.claudeActivity, { handled: {} })
    scheduleWrite(paths.claudeUsage, {})
  },
}
