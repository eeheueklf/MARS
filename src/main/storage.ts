import { app } from 'electron'
import { join } from 'path'
import fs from 'fs'

// 앱 이름이 바뀌어도 데이터 경로는 고정
const dataDir = join(app.getPath('appData'), 'mars-widget', 'data')
fs.mkdirSync(dataDir, { recursive: true })

// 이전 앱 이름들에서 자동 마이그레이션
const legacyRoots = ['MARS', 'todo-widget'].map(name =>
  join(app.getPath('appData'), name, 'data')
)
for (const legacyDir of legacyRoots) {
  if (!fs.existsSync(legacyDir)) continue
  for (const file of fs.readdirSync(legacyDir)) {
    const dest = join(dataDir, file)
    if (!fs.existsSync(dest)) {
      fs.renameSync(join(legacyDir, file), dest)
    }
  }
  try { fs.rmdirSync(legacyDir) } catch { /* 비어있지 않으면 무시 */ }
}

const paths = {
  todos:       join(dataDir, 'todos.json'),
  nextTodos:   join(dataDir, 'next-todos.json'),
  notes:       join(dataDir, 'notes.json'),
  settings:    join(dataDir, 'settings.json'),
  inbox:       join(dataDir, 'inbox.json'),
  journals:    join(dataDir, 'journals.json'),
  planner:     join(dataDir, 'planner.json'),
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

// One-time migration: merge next-todos.json into todos.json and assign dates
function migrateToUnified(): void {
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const nextTodosData = readJson<any[]>(paths.nextTodos, [])
  const todos = readJson<any[]>(paths.todos, [])

  const needsMigration = nextTodosData.length > 0 || todos.some((t: any) => !t.date)
  if (!needsMigration) return

  const migratedTodos = todos.map((t: any) => t.date ? t : { ...t, date: today })
  const merged = [...migratedTodos, ...nextTodosData]

  writeJson(paths.todos, merged)
  if (nextTodosData.length > 0) writeJson(paths.nextTodos, [])
}

migrateToUnified()

export const storage = {
  loadTodos:    () => readJson<unknown[]>(paths.todos, []),
  saveTodos:    (data: unknown[]) => writeJson(paths.todos, data),
  loadNotes:    () => readJson<unknown[]>(paths.notes, []),
  saveNotes:    (data: unknown[]) => writeJson(paths.notes, data),
  loadSettings: () => readJson<unknown>(paths.settings, null),
  saveSettings: (data: unknown) => writeJson(paths.settings, data),
  loadInbox:    () => readJson<unknown[]>(paths.inbox, []),
  saveInbox:    (data: unknown[]) => writeJson(paths.inbox, data),
  loadJournals: () => readJson<unknown[]>(paths.journals, []),
  saveJournals: (data: unknown[]) => writeJson(paths.journals, data),
  loadPlanner:  () => readJson<unknown>(paths.planner, {}),
  savePlanner:  (data: unknown) => writeJson(paths.planner, data),
  loadWindowState: () => readJson<WindowState | null>(paths.windowState, null),
  saveWindowState: (data: WindowState) => writeJson(paths.windowState, data),
  // 창 위치·설정을 제외한 모든 로컬 기록 삭제
  clearAllRecords: () => {
    writeJson(paths.todos, [])
    writeJson(paths.nextTodos, [])
    writeJson(paths.notes, [])
    writeJson(paths.inbox, [])
    writeJson(paths.journals, [])
    writeJson(paths.planner, {})
  },
}
