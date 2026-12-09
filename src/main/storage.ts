import { app } from 'electron'
import { join } from 'path'
import fs from 'fs'
import type { UsageByDay } from './claudeUsage'

// 앱 이름이 바뀌어도 데이터 경로는 고정
const dataDir = join(app.getPath('appData'), 'mars-widget', 'data')

const paths = {
  todos:       join(dataDir, 'todos.json'),
  notes:       join(dataDir, 'notes.json'),
  journals:    join(dataDir, 'journals.json'),
  wiki:        join(dataDir, 'wiki.json'),
  windowState: join(dataDir, 'window-state.json'),
  claudeUsage: join(dataDir, 'claude-usage.json'),
  claudeActivity: join(dataDir, 'claude-activity.json'),
}

// 'Claude Code로 한 일 제안' — 이 기기에만 둔다
export type ClaudeActivityState = {
  enabled: boolean                                  // 설정. 기본은 꺼짐
  names: Record<string, string>                     // 구간 id → 요약한 이름 (다시 요약하지 않게)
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
const journalsStore = defineJsonStore<unknown[]>(paths.journals, [])
const wikiStore     = defineJsonStore<unknown[]>(paths.wiki, [])
const windowStore   = defineJsonStore<WindowState | null>(paths.windowState, null)
const claudeUsageStore = defineJsonStore<UsageByDay>(paths.claudeUsage, {})
const claudeActivityStore = defineJsonStore<ClaudeActivityState>(paths.claudeActivity, { enabled: false, names: {}, handled: {} })

export const storage = {
  loadTodos:    () => todosStore.load(),
  saveTodos:    (data: unknown[]) => todosStore.save(data),
  loadNotes:    () => notesStore.load(),
  saveNotes:    (data: unknown[]) => notesStore.save(data),
  loadJournals: () => journalsStore.load(),
  saveJournals: (data: unknown[]) => journalsStore.save(data),
  loadWiki:     () => wikiStore.load(),
  saveWiki:     (data: unknown[]) => wikiStore.save(data),
  loadWindowState: () => windowStore.load(),
  saveWindowState: (data: WindowState) => windowStore.save(data),
  loadClaudeUsage: () => claudeUsageStore.load(),
  saveClaudeUsage: (data: UsageByDay) => claudeUsageStore.save(data),
  loadClaudeActivity: () => claudeActivityStore.load(),
  saveClaudeActivity: (data: ClaudeActivityState) => claudeActivityStore.save(data),
  // 창 위치·설정을 제외한 모든 로컬 기록 삭제
  clearAllRecords: () => {
    initStorage()
    for (const p of [paths.todos, paths.notes, paths.journals, paths.wiki]) scheduleWrite(p, [])
    // 없앤 기능들의 예전 기록은 파일째 지운다
    for (const name of ['next-todos.json', 'inbox.json', 'planner.json', 'period-notes.json', 'settings.json']) {
      fs.rmSync(join(dataDir, name), { force: true })
    }
    // Claude Code 제안의 이름·확정/무시 기록도 지운다 (켜고 끈 설정은 남긴다)
    scheduleWrite(paths.claudeActivity, { ...claudeActivityStore.load(), names: {}, handled: {} })
  },
}
