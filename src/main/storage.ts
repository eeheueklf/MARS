import { app } from 'electron'
import { basename, join } from 'path'
import { watchFolder } from './watchFolder'
import { randomUUID } from 'crypto'
import { recordChecks, validTodo } from './recordValidation'
import { isPhotoName, MAX_PHOTOS } from '../shared/photos'
import fs from 'fs'
import { flushPendingWritesSync, onWriteStuck, pendingData, stuckWrites, readJsonFile, scheduleWrite, setAsideCorrupt, writeJsonSync } from './jsonFile'
import { listBackups, makeBackup, readBackup, type Records } from './backup'
import { prunePhotos, readPhoto, savePhoto } from './photos'
import type { UsageByDay } from '../shared/claude'
import type { Settings } from '../shared/settings'
import { loadSettings } from './settingsFile'
import { recoverBatch, RECORD_FILES, replaceRecords, retryRollback } from './recordBatch'

// 앱 이름이 바뀌어도 데이터 경로는 고정
// 이 기기의 기록 폴더 — 설정의 '기록 폴더 열기'가 연다
export const dataDir = join(app.getPath('appData'), 'mars-widget', 'data')

recoverBatch(dataDir)
const ensureRecovered = () => retryRollback(dataDir)
const settingsPath = join(dataDir, 'settings.json')
let settings = loadSettings(dataDir)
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
  wiki:        join(recordDir, 'wiki.json'),
  roadmap:     join(recordDir, 'roadmap.json'),
  board:       join(recordDir, 'board.json'),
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

// 기록이 디스크에 써지지 않고 있나 — 바뀔 때마다 알린다 (화면이 경고를 띄운다)
const recordPaths = [...RECORD_FILES.map(name => join(recordDir, name)), paths.claudeActivity, settingsPath]
export const flushRecords = (): boolean => flushPendingWritesSync(recordPaths).length === 0
export const saveFailing = (): boolean => stuckWrites().some(p => recordPaths.includes(p))
export const onSaveFailing = (fn: (failing: boolean) => void): void => onWriteStuck(() => fn(saveFailing()))

const isRecord = (v: unknown): boolean => typeof v === 'object' && v !== null && !Array.isArray(v)

// 기록 파일이 깨져서 옆으로 치워 두었을 때 알린다 (ipc.ts 가 안내 창을 띄운다)
let corruptListener: (path: string, backup: string) => void = () => {}
export function onCorruptRecord(fn: (path: string, backup: string) => void): void {
  corruptListener = fn
}

type StoreOptions = {
  record?: boolean    // 사용자의 기록 — 깨졌으면 알린다
  readOnly?: boolean  // 보기 전용 폴더의 파일 — 치우지도 쓰지도 않는다
}

// 파일을 읽는다. 없으면 fallback. 깨졌거나 모양이 다르면(valid) 옆으로 치워 두고 fallback 으로 새로 시작한다.
// 잠깐 못 읽은 것(잠김 등)은 던진다 — 빈 값으로 돌려주면 그 위에 저장해 기록을 덮어쓰게 된다.
function readJson<T>(path: string, fallback: T, valid: (v: unknown) => boolean, opts: StoreOptions): T {
  // 대기 중이거나 쓰는 중인 값이 있으면 그 쪽이 최신. 디스크엔 아직 반영 안 됐을 수 있음.
  const pending = pendingData(path)
  if (pending) return pending.data as T
  const r = readJsonFile(path)
  if (r.state === 'missing') {
    // 연결이 끊긴 폴더와, 연결된 폴더에 아직 없는 파일을 구분한다.
    if (opts.readOnly && !fs.statSync(recordDir).isDirectory()) throw new Error('[storage] view folder unavailable')
    return fallback
  }
  if (r.state === 'ok' && valid(r.value)) return r.value as T
  // 동기화 도구가 받는 중인 파일일 수 있다 — 화면은 앞서 읽은 것을 그대로 둔다
  if (opts.readOnly) throw new Error(`[storage] unreadable ${path}`)
  const backup = setAsideCorrupt(path)
  console.error('[storage] corrupt file set aside', path, '→', backup)
  if (opts.record) corruptListener(path, backup)
  return fallback
}

export { flushPendingWritesSync }

let initialized = false
export function initStorage(): void {
  if (initialized) return
  fs.mkdirSync(dataDir, { recursive: true })
  initialized = true
}

function defineJsonStore<T>(path: string, fallback: T, valid: (v: unknown) => boolean, opts: StoreOptions = {}) {
  return {
    load: (): T => { initStorage(); ensureRecovered(); return readJson<T>(path, fallback, valid, opts) },
    save: (data: T): void => {
      if (!valid(data)) throw new TypeError(`[storage] refusing to save malformed data to ${path}`)
      initStorage()
      scheduleWrite(path, data, ensureRecovered)
    },
  }
}

// 기록(할 일·메모·일기·노트·로드맵) — 보기 전용이면 읽기만 하고 쓰지 않는다
function defineRecordStore<T>(path: string, fallback: T, valid: (v: unknown) => boolean) {
  const store = defineJsonStore<T>(path, fallback, valid, { record: true, readOnly: !!viewFolder })
  return viewFolder ? { ...store, save: () => {} } : store
}
function defineListStore(path: string) {
  const store = defineRecordStore<unknown[]>(path, [], Array.isArray)
  const valid = recordChecks[basename(path)]
  return {
    load() {
      const rows = store.load()
      const good = rows.filter(valid)
      if (rows.length === good.length) return rows
      if (!viewFolder) {
        // 원본 전체를 보관한 뒤 정상 행만 교체한다. 복사 실패 시 원본을 그대로 둔다.
        const copy = path.replace(/\.json$/, `.corrupt-${randomUUID()}.json`)
        fs.copyFileSync(path, copy, fs.constants.COPYFILE_EXCL)
        if (!writeJsonSync(path, good)) throw new Error(`[storage] cannot repair ${path}`)
        corruptListener(path, copy)
      }
      return good
    },
    save(rows: unknown[]) {
      if (!Array.isArray(rows) || !rows.every(valid)) throw new TypeError(`[storage] invalid records ${path}`)
      store.save(rows)
    },
  }
}

const todosStore    = defineListStore(paths.todos)
const notesStore    = defineListStore(paths.notes)
const journalsStore = defineListStore(paths.journals)
const wikiStore     = defineListStore(paths.wiki)
const roadmapStore  = defineListStore(paths.roadmap)
const boardStore    = defineListStore(paths.board)
const windowStore   = defineJsonStore<WindowState | null>(paths.windowState, null, v => v === null || isRecord(v))
const claudeUsageStore = defineJsonStore<UsageByDay>(paths.claudeUsage, {}, isRecord)
const claudeActivityStore = defineJsonStore<Partial<ClaudeActivityState>>(paths.claudeActivity, {}, isRecord)

// 보기 전용 폴더를 정한다 (null 이면 끈다). 바로 써 두고, 부른 쪽이 앱을 다시 켠다.
export function setViewFolder(folder: string | null): void {
  const next = { ...settings, viewFolder: folder }
  if (!flushRecords() || !writeJsonSync(settingsPath, next)) throw new Error('[storage] restart blocked')
  settings = next
}

// 보기 전용일 때 폴더의 기록 파일이 바뀌면 알린다 (동기화 도구가 임시 파일을 거쳐 바꾸므로 잠깐 모았다가 한 번)
export function watchViewFolder(onChange: () => void): void {
  if (viewFolder) watchFolder(viewFolder, onChange)
}

// ── 백업 ── 이 기기의 기록만 (보기 전용이면 하지 않는다)
const backupDir = join(dataDir, 'backups')
const BACKUP_CHECK_MS = 60 * 60_000
const photoDir = join(recordDir, 'photos')

const pad = (n: number) => String(n).padStart(2, '0')
const dayName = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// 하루에 한 번 — 켤 때, 그리고 켜 둔 채 날이 바뀌면
export function startBackups(): void {
  if (viewFolder) return
  const run = () => {
    try { ensureRecovered() } catch (err) { console.error('[backup] rollback pending', err); return }
    try { makeBackup(RECORD_FILES, dataDir, backupDir, dayName(new Date())) } catch (err) { console.error('[backup] failed', err) }
    try { dropUnusedPhotos() } catch (err) { console.error('[photos] prune failed', err) }
  }
  run()
  setInterval(run, BACKUP_CHECK_MS)
}

// 지금 판과 남아 있는 백업 어디에도 없는 사진을 지운다 — 백업으로 되돌리면 그날의 사진도 돌아오게.
// 판의 기록이 없거나 저장되지 않고 있으면 무엇을 쓰는지 알 수 없으니 그대로 둔다
function dropUnusedPhotos(): void {
  if (!fs.existsSync(paths.board) || pendingData(paths.board) || saveFailing()) return
  const aside = fs.readdirSync(dataDir).filter(n => n.startsWith('board.corrupt-')).map(n => join(dataDir, n))
  const backedUp = listBackups(backupDir).map(n => join(backupDir, n, 'board.json')).filter(p => fs.statSync(p, { throwIfNoEntry: false }))
  prunePhotos(photoDir, [paths.board, ...aside, ...backedUp])
}

export const backups = {
  list: (): string[] => { ensureRecovered(); return viewFolder ? [] : listBackups(backupDir) },
  read: (name: string): Records | null => { ensureRecovered(); return viewFolder ? null : readBackup(RECORD_FILES, backupDir, name) },
  // 고른 백업으로 되돌린다. 지금 기록을 먼저 백업해 두고, 그게 안 되면 던진다 (되돌린 것을 다시 무를 수 있게)
  restore: (records: Records): void => {
    if (viewFolder) return
    ensureRecovered()
    if (!flushRecords()) throw new Error('[backup] unsaved records')
    const now = new Date()
    const name = `${dayName(now)}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    if (!makeBackup(RECORD_FILES, dataDir, backupDir, name)) throw new Error('[backup] duplicate snapshot')
    replaceRecords(dataDir, records)
  },
}

export const storage = {
  acceptProposal: (block: unknown, handled: ClaudeActivityState['handled']): void => {
    if (viewFolder || !validTodo(block)) throw new Error('[storage] invalid proposal')
    const todos = todosStore.load()
    replaceRecords(dataDir, { 'todos.json': [...todos, block], 'claude-activity.json': { handled } })
  },
  loadTodos:    () => todosStore.load(),
  saveTodos:    (data: unknown[]) => todosStore.save(data),
  loadNotes:    () => notesStore.load(),
  saveNotes:    (data: unknown[]) => notesStore.save(data),
  loadJournals: () => journalsStore.load(),
  saveJournals: (data: unknown[]) => journalsStore.save(data),
  loadWiki:     () => wikiStore.load(),
  saveWiki:     (data: unknown[]) => wikiStore.save(data),
  loadRoadmap:  () => roadmapStore.load(),
  saveRoadmap:  (data: unknown[]) => roadmapStore.save(data),
  loadBoard:    () => boardStore.load(),
  saveBoard:    (data: unknown[]) => boardStore.save(data),
  loadPhoto:    (name: string) => { ensureRecovered(); return readPhoto(photoDir, name) },
  addPhotos: (items: { year: string; photo?: string }[], photos: { photo: string; bytes: Uint8Array }[]) => {
    if (viewFolder || !Array.isArray(items) || !items.length || !items.every(recordChecks['board.json'])
        || !Array.isArray(photos)) throw Error('[board] invalid items')
    const board = boardStore.load() as typeof items
    const year = items[0].year
    const names = new Set(items.flatMap(t => t.photo ?? []))
    if (items.some(t => t.year !== year) || names.size !== photos.length || items.filter(t => t.photo).length !== photos.length
        || board.filter(t => t.year === year && t.photo).length + photos.length > MAX_PHOTOS) throw Error('[board] invalid batch')
    const created: string[] = []
    try {
      for (const { photo, bytes } of photos) {
        if (!isPhotoName(photo) || !names.delete(photo) || fs.lstatSync(join(photoDir, photo), { throwIfNoEntry: false })) throw Error('[board] invalid photo')
        savePhoto(photoDir, photo, bytes)
        created.push(photo)
      }
      replaceRecords(dataDir, { 'board.json': [...board, ...items] })
    } catch (err) {
      for (const photo of created) {
        try { fs.unlinkSync(join(photoDir, photo)) } catch (e) { console.warn('[board] cleanup deferred', e) }
      }
      throw err
    }
  },
  // 창 위치는 못 읽어도 켜져야 한다 — 기본 위치로
  loadWindowState: (): WindowState | null => { try { return windowStore.load() } catch { return null } },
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
  clearAllRecords: (): boolean => {
    if (viewFolder) throw new Error('[storage] read only')
    if (!flushRecords()) throw new Error('[storage] unsaved records')
    return replaceRecords(dataDir, null)
  },
}
