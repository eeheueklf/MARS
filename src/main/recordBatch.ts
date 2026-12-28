import fs from 'fs'
import { join } from 'path'
import { flushPendingWritesSync, readJsonFile } from './jsonFile'

export const RECORD_FILES = ['todos.json', 'notes.json', 'journals.json', 'wiki.json', 'roadmap.json', 'board.json']
const ALL_FILES = [...RECORD_FILES, 'claude-activity.json', 'claude-usage.json',
  'next-todos.json', 'inbox.json', 'period-notes.json', 'planner.json']
const FOLDERS = ['backups', 'photos']

// 같은 디스크 안에서 원본을 보관한 채 교체한다. 폴더 이름을 바꾼 시점부터 새 기록이 확정된다.
// 앱이 중간에 종료되면 다음 시작 때 pending 은 원복하고 committed 는 정리만 한다.
const PENDING = '.mars-pending'
const COMMITTED = '.mars-committed'
const incomplete = new Set<string>()

function exists(path: string): boolean {
  return !!fs.lstatSync(path, { throwIfNoEntry: false })
}

function rollback(dir: string): void {
  incomplete.add(dir)
  const work = join(dir, PENDING)
  for (const name of [...ALL_FILES, ...FOLDERS]) {
    const old = join(work, 'old', name)
    const target = join(dir, name)
    if (exists(old)) fs.renameSync(old, target)
    else if (ALL_FILES.includes(name) && exists(join(work, 'absent', name))) fs.rmSync(target, { force: true })
  }
  fs.rmSync(work, { recursive: true, force: true })
  incomplete.delete(dir)
}

// 원복 중에도 잠금이 걸릴 수 있다. 기존 파일이 돌아오기 전에 새 편집이 써지지 않게 한다.
export function retryRollback(dir: string): void {
  if (incomplete.has(dir)) rollback(dir)
}

export function recoverBatch(dir: string): void {
  if (exists(join(dir, PENDING))) rollback(dir)
  if (exists(join(dir, COMMITTED))) fs.rmSync(join(dir, COMMITTED), { recursive: true })
}

function flushFiles(dir: string, names: string[]): void {
  if (flushPendingWritesSync(names.map(n => join(dir, n))).length) throw new Error('[storage] unsaved records')
}

// 전체 삭제 때는 기존 파일과 폴더를 모두 옮긴다. 없는 기록은 일반 로드에서 빈 목록으로 읽힌다.
// false 는 교체가 확정됐으나 이전 파일 정리가 남은 경우다.
export function replaceRecords(dir: string, records: Record<string, unknown> | null): boolean {
  recoverBatch(dir)
  const names = records ? Object.keys(records) : [...ALL_FILES, ...FOLDERS]
  if (records && names.some(n => !ALL_FILES.includes(n))) throw new Error('[storage] unknown record')
  flushFiles(dir, names)
  const work = join(dir, PENDING)
  const committed = join(dir, COMMITTED)
  fs.mkdirSync(work)
  try {
    for (const folder of ['new', 'old', 'absent']) fs.mkdirSync(join(work, folder))
    for (const [name, value] of Object.entries(records ?? {})) {
      const path = join(work, 'new', name)
      fs.writeFileSync(path, JSON.stringify(value), { flush: true })
      if (readJsonFile(path).state !== 'ok') throw new Error(`[storage] invalid staged ${name}`)
    }
    for (const name of names) {
      const target = join(dir, name)
      const stat = fs.lstatSync(target, { throwIfNoEntry: false })
      if (stat) {
        if (FOLDERS.includes(name) ? !stat.isDirectory() : !stat.isFile()) throw new Error(`[storage] invalid target ${name}`)
        fs.renameSync(target, join(work, 'old', name))
      } else if (records) {
        fs.writeFileSync(join(work, 'absent', name), '', { flush: true })
      }
    }
    if (records) for (const name of names) fs.renameSync(join(work, 'new', name), join(dir, name))
    fs.renameSync(work, committed)
  } catch (err) {
    rollback(dir)
    throw err
  }
  try {
    fs.rmSync(committed, { recursive: true })
    return true
  } catch (err) {
    console.error('[storage] cleanup pending', err)
    return false
  }
}
