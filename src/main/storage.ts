import { app } from 'electron'
import { join } from 'path'
import fs from 'fs'
import { migrateLegacyDataDirs, migrateToUnified } from './migrations'

// 앱 이름이 바뀌어도 데이터 경로는 고정
const dataDir = join(app.getPath('appData'), 'mars-widget', 'data')

const paths = {
  todos:       join(dataDir, 'todos.json'),
  nextTodos:   join(dataDir, 'next-todos.json'),
  notes:       join(dataDir, 'notes.json'),
  settings:    join(dataDir, 'settings.json'),
  inbox:       join(dataDir, 'inbox.json'),
  journals:    join(dataDir, 'journals.json'),
  planner:     join(dataDir, 'planner.json'),
  wiki:        join(dataDir, 'wiki.json'),
  periodNotes: join(dataDir, 'period-notes.json'),
  windowState: join(dataDir, 'window-state.json'),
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
  try {
    return JSON.parse(fs.readFileSync(path, 'utf-8')) as T
  } catch {
    return fallback
  }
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
  migrateLegacyDataDirs(dataDir)
  migrateToUnified(paths)
  initialized = true
}

function defineJsonStore<T>(path: string, fallback: T) {
  return {
    load: (): T => { initStorage(); return readJson<T>(path, fallback) },
    save: (data: T): void => { initStorage(); scheduleWrite(path, data) },
  }
}

const todosStore    = defineJsonStore<unknown[]>(paths.todos, [])
const notesStore    = defineJsonStore<unknown[]>(paths.notes, [])
const settingsStore = defineJsonStore<unknown>(paths.settings, null)
const inboxStore    = defineJsonStore<unknown[]>(paths.inbox, [])
const journalsStore = defineJsonStore<unknown[]>(paths.journals, [])
const wikiStore     = defineJsonStore<unknown[]>(paths.wiki, [])
const periodNotesStore = defineJsonStore<unknown>(paths.periodNotes, {})
const windowStore   = defineJsonStore<WindowState | null>(paths.windowState, null)

export const storage = {
  loadTodos:    () => todosStore.load(),
  saveTodos:    (data: unknown[]) => todosStore.save(data),
  loadNotes:    () => notesStore.load(),
  saveNotes:    (data: unknown[]) => notesStore.save(data),
  loadSettings: () => settingsStore.load(),
  saveSettings: (data: unknown) => settingsStore.save(data),
  loadInbox:    () => inboxStore.load(),
  saveInbox:    (data: unknown[]) => inboxStore.save(data),
  loadJournals: () => journalsStore.load(),
  saveJournals: (data: unknown[]) => journalsStore.save(data),
  loadWiki:     () => wikiStore.load(),
  saveWiki:     (data: unknown[]) => wikiStore.save(data),
  loadPeriodNotes: () => periodNotesStore.load(),
  savePeriodNotes: (data: unknown) => periodNotesStore.save(data),
  loadWindowState: () => windowStore.load(),
  saveWindowState: (data: WindowState) => windowStore.save(data),
  // 창 위치·설정을 제외한 모든 로컬 기록 삭제
  clearAllRecords: () => {
    initStorage()
    scheduleWrite(paths.todos, [])
    scheduleWrite(paths.nextTodos, [])
    scheduleWrite(paths.notes, [])
    scheduleWrite(paths.inbox, [])
    scheduleWrite(paths.journals, [])
    scheduleWrite(paths.planner, {})  // 없앤 플래너 기능의 예전 기록
    scheduleWrite(paths.wiki, [])
    scheduleWrite(paths.periodNotes, {})
  },
}
