import fs from 'fs'
import { join } from 'path'
import { readJsonFile } from './jsonFile'

// 기록 백업 — 하루에 한 번 기록 파일들을 backups/날짜 폴더에 복사해 두고, 고른 날로 되돌린다.
// 어디에 언제 할지는 storage.ts 가 정한다. Electron 을 부르지 않으므로 test/ 에서 바로 시험한다.

const KEEP_DAYS = 7      // 날마다 만든 것
const KEEP_BEFORE = 5    // 되돌리기 직전에 만든 것
const DAILY = /^\d{4}-\d{2}-\d{2}$/
const BEFORE = /^\d{4}-\d{2}-\d{2}_\d{6}$/

export type Records = Record<string, unknown[]>  // 파일 이름 → 목록

// 백업 이름들 — 새것부터
export function listBackups(dir: string): string[] {
  let names: string[]
  try { names = fs.readdirSync(dir) } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw err
  }
  return names.filter(n => DAILY.test(n) || BEFORE.test(n)).sort().reverse()
}

// 지금 파일들을 name 폴더에 복사한다. 이미 있거나 담을 기록이 하나도 없으면 만들지 않는다 (만들었으면 true).
// 깨진 파일은 빼고, 잠긴 파일이 있으면 던진다 — 빠진 채로 그날의 백업이 되지 않게
export function makeBackup(files: string[], from: string, dir: string, name: string): boolean {
  const target = join(dir, name)
  if (fs.existsSync(target)) return false
  const before = BEFORE.test(name)
  const found = files.flatMap(file => {
    const r = readJsonFile(join(from, file))
    if (r.state === 'ok' && Array.isArray(r.value)) return [{ file, list: r.value }]
    if (!before) return []
    if (r.state !== 'missing') throw new Error(`[backup] invalid ${file}`)
    // 되돌리기 직전에는 비어 있던 목록도 되살릴 수 있어야 한다.
    return [{ file, list: [] }]
  })
  if (!before && !found.some(f => f.list.length)) return false
  // 다른 이름으로 다 만든 뒤 바꾼다 — 만들다 꺼져도 반쪽짜리 백업이 남지 않는다
  const tmp = join(dir, `${name}.tmp`)
  fs.rmSync(tmp, { recursive: true, force: true })
  fs.mkdirSync(tmp, { recursive: true })
  for (const { file, list } of found) fs.writeFileSync(join(tmp, file), JSON.stringify(list), { flush: true })
  fs.renameSync(tmp, target)
  prune(dir)
  return true
}

function prune(dir: string): void {
  const names = listBackups(dir)
  const old = [...names.filter(n => DAILY.test(n)).slice(KEEP_DAYS), ...names.filter(n => BEFORE.test(n)).slice(KEEP_BEFORE)]
  for (const n of old) fs.rmSync(join(dir, n), { recursive: true, force: true })
}

// 백업에 든 기록 — 없는 백업이면 null. 백업에 없던 파일은 빠진다 (되돌릴 때 지금 것을 그대로 둔다)
export function readBackup(files: string[], dir: string, name: string): Records | null {
  if (!listBackups(dir).includes(name)) return null
  const records = Object.fromEntries(files.flatMap(file => {
    const r = readJsonFile(join(dir, name, file))
    if (r.state === 'missing') return []
    if (r.state !== 'ok' || !Array.isArray(r.value)) throw new Error(`[backup] invalid ${file}`)
    return [[file, r.value]]
  }))
  return Object.keys(records).length ? records : null
}
