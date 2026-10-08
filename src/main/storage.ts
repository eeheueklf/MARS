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
  windowState: join(dataDir, 'window-state.json'),
}

export type WindowState = {
  width: number
  height: number
  x?: number
  y?: number
}

function readJson<T>(path: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(path, 'utf-8')) as T
  } catch {
    return fallback
  }
}

function writeJson(path: string, data: unknown): void {
  fs.writeFileSync(path, JSON.stringify(data), 'utf-8')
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
    save: (data: T): void => { initStorage(); writeJson(path, data) },
  }
}

const todosStore    = defineJsonStore<unknown[]>(paths.todos, [])
const notesStore    = defineJsonStore<unknown[]>(paths.notes, [])
const settingsStore = defineJsonStore<unknown>(paths.settings, null)
const inboxStore    = defineJsonStore<unknown[]>(paths.inbox, [])
const journalsStore = defineJsonStore<unknown[]>(paths.journals, [])
const plannerStore  = defineJsonStore<unknown>(paths.planner, {})
const wikiStore     = defineJsonStore<unknown[]>(paths.wiki, [])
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
  loadPlanner:  () => plannerStore.load(),
  savePlanner:  (data: unknown) => plannerStore.save(data),
  loadWiki:     () => wikiStore.load(),
  saveWiki:     (data: unknown[]) => wikiStore.save(data),
  loadWindowState: () => windowStore.load(),
  saveWindowState: (data: WindowState) => windowStore.save(data),
  // 창 위치·설정을 제외한 모든 로컬 기록 삭제
  clearAllRecords: () => {
    initStorage()
    writeJson(paths.todos, [])
    writeJson(paths.nextTodos, [])
    writeJson(paths.notes, [])
    writeJson(paths.inbox, [])
    writeJson(paths.journals, [])
    writeJson(paths.planner, {})
    writeJson(paths.wiki, [])
  },
}
