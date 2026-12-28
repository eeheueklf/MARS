import fs from 'fs'

// JSON 파일 하나를 안전하게 읽고 쓴다 — 경로를 정하는 storage.ts 가 쓴다.
// Electron 을 부르지 않으므로 test/ 에서 node 로 바로 시험한다.

// ── 읽기 ──

// 없는 파일(missing)과 깨진 파일(corrupt)을 구분한다. 그 밖의 읽기 실패(잠김·권한)는 던진다 —
// 잠깐 못 읽은 것을 "기록 없음"으로 돌려주면, 화면이 빈 목록에 새 항목을 얹어 저장해 기록 전체를 덮어쓴다.
export type ReadResult = { state: 'ok'; value: unknown } | { state: 'missing' } | { state: 'corrupt' }

export function readJsonFile(path: string): ReadResult {
  let text: string
  try {
    text = fs.readFileSync(path, 'utf-8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { state: 'missing' }
    throw err
  }
  try {
    return { state: 'ok', value: JSON.parse(text.replace(/^﻿/, '')) }  // 메모장으로 고친 파일의 BOM
  } catch {
    return { state: 'corrupt' }
  }
}

// 읽을 수 없는 파일을 옆으로 치워 둔다 ('todos.json' → 'todos.corrupt-20261210-213045.json') — 치운 경로를 돌려준다.
// 치우고 나면 그 자리는 없는 파일이 되어 새로 시작할 수 있고, 원래 내용은 남는다. 못 치우면 던진다 (덮어쓰게 두지 않는다).
export function setAsideCorrupt(path: string, now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`
  const backup = `${path.replace(/\.json$/, '')}.corrupt-${stamp}.json`
  fs.renameSync(path, backup)
  return backup
}

// ── 쓰기 ──
// 임시 파일에 다 쓰고(fsync) 이름을 바꿔 끼운다 — 쓰다가 꺼져도 원래 파일이나 새 파일 중 하나가 온전히 남는다.

// 바로 쓴다. 잘 써졌으면 true
export function writeJsonSync(path: string, data: unknown, prepare?: () => void): boolean {
  const tmp = path + '.sync.tmp'  // 비동기 쓰기(.tmp)가 쓰는 중이어도 겹치지 않게 다른 이름
  try {
    prepare?.()
    fs.writeFileSync(tmp, JSON.stringify(data), { flush: true })
    fs.renameSync(tmp, path)
    return true
  } catch (err) {
    console.error('[storage] sync write failed', path, err)
    try { fs.unlinkSync(tmp) } catch { /* ignore */ }
    return false
  }
}

// 경로마다 아직 디스크에 다 반영되지 않은 값. 디스크 쓰기를 모아서(디바운스) 하고, 그동안 메모리 캐시 역할도 한다.
// 값은 쓰기가 끝날 때까지 여기 남는다 — 쓰는 중에 읽어도 최신 값이 나오고, 쓰는 중에 종료해도 flush 가 챙긴다.
type Slot = {
  data: unknown
  prepare?: () => void
  rev: number           // 값이 바뀔 때마다 오른다
  savedRev: number      // 디스크에 반영된 rev
  timer: NodeJS.Timeout | null
  writing: boolean      // 비동기 쓰기 중 — 경로마다 한 번에 하나만 쓴다
  fails: number         // 잇달아 실패한 횟수
}
const slots = new Map<string, Slot>()
const DEBOUNCE_MS = 150
const RETRY_MS = 1000
const MAX_RETRIES = 5
const SLOW_RETRY_MS = 30_000  // 잇달아 실패하면 뜸하게 계속 다시 쓴다

// 디스크에 쓰지 못하고 있는 파일들 — 두 번 잇달아 실패하면(잠깐 잡힌 것이 아니면) 알리고, 써지면 다시 알린다
const stuck = new Set<string>()
let stuckListener: (paths: string[]) => void = () => {}
export function onWriteStuck(fn: (paths: string[]) => void): void { stuckListener = fn }
export const stuckWrites = (): string[] => [...stuck]
function setStuck(path: string, on: boolean): void {
  if (stuck.has(path) === on) return
  if (on) stuck.add(path)
  else stuck.delete(path)
  stuckListener(stuckWrites())
}

export function scheduleWrite(path: string, data: unknown, prepare?: () => void): void {
  const slot = slots.get(path) ?? { data, rev: 0, savedRev: 0, timer: null, writing: false, fails: 0 }
  slots.set(path, slot)
  slot.data = data
  slot.prepare = prepare
  slot.rev++
  arm(path, slot, DEBOUNCE_MS)
}

function arm(path: string, slot: Slot, ms: number): void {
  if (slot.timer) clearTimeout(slot.timer)
  slot.timer = setTimeout(() => {
    slot.timer = null
    void drain(path, slot)
  }, ms)
}

async function drain(path: string, slot: Slot): Promise<void> {
  if (slot.writing) return  // 쓰던 것이 끝나면 그쪽이 이어서 쓴다
  slot.writing = true
  const rev = slot.rev
  const tmp = path + '.tmp'
  let failed = false
  try {
    const file = await fs.promises.open(tmp, 'w')
    try {
      await file.writeFile(JSON.stringify(slot.data), 'utf-8')
      await file.sync()
    } finally {
      await file.close()
    }
    // 쓰는 사이 새 값이 왔거나 flush 가 이미 썼으면 이 임시 파일은 낡았다 — 끼우지 않는다.
    // 확인과 이름 바꾸기를 한 번에(동기로) 해서, 그 사이에 flush 가 끼어들어 낡은 값이 새 값을 덮는 일이 없게 한다.
    if (rev === slot.rev && slot.savedRev !== rev) {
      slot.prepare?.()
      fs.renameSync(tmp, path)
      slot.savedRev = rev
    } else {
      await fs.promises.unlink(tmp).catch(() => {})
    }
  } catch (err) {
    failed = true
    console.error('[storage] async write failed', path, err)
    await fs.promises.unlink(tmp).catch(() => {})
  }
  slot.writing = false
  if (!failed && slot.savedRev === slot.rev) {
    slot.fails = 0
    setStuck(path, false)
  }

  if (slot.savedRev === slot.rev) {
    if (slot.timer) clearTimeout(slot.timer)
    if (slots.get(path) === slot) slots.delete(path)
  } else if (failed) {
    // 동기화 도구·백신이 파일을 잡고 있으면 잠깐 실패한다 — 값은 메모리에 두고 다시 쓴다
    if (++slot.fails >= 2) setStuck(path, true)
    if (!slot.timer) arm(path, slot, slot.fails <= MAX_RETRIES ? RETRY_MS : SLOW_RETRY_MS)
  } else if (!slot.timer) {
    void drain(path, slot)  // 쓰는 동안 새 값의 타이머가 이미 울렸다
  }
}

// 아직 디스크에 반영되지 않은 값이 있으면 그 값 (디스크보다 최신)
export function pendingData(path: string): { data: unknown } | undefined {
  const slot = slots.get(path)
  return slot && slot.savedRev !== slot.rev ? { data: slot.data } : undefined
}

// 앱 종료 전 — 디스크에 반영되지 않은 값을 모두 동기로 쓴다 (대기 중인 것, 쓰는 중인 것 모두)
export function flushPendingWritesSync(only?: readonly string[]): string[] {
  const failed: string[] = []
  for (const [path, slot] of slots) {
    if (only && !only.includes(path)) continue
    if (slot.timer) { clearTimeout(slot.timer); slot.timer = null }
    if (slot.savedRev !== slot.rev && !writeJsonSync(path, slot.data, slot.prepare)) {
      failed.push(path)
      setStuck(path, true)
      arm(path, slot, RETRY_MS)
      continue
    }
    slot.savedRev = slot.rev
    slot.fails = 0
    setStuck(path, false)
    if (!slot.writing) slots.delete(path)
  }
  return failed
}
