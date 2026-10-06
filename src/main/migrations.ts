import { app } from 'electron'
import { join } from 'path'
import fs from 'fs'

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

// 이전 앱 이름들에서 자동 마이그레이션
export function migrateLegacyDataDirs(dataDir: string): void {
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
}

// One-time migration: merge next-todos.json into todos.json and assign dates
export function migrateToUnified(paths: { todos: string; nextTodos: string }): void {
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
