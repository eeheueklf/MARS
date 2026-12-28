import fs from 'fs'
import { join } from 'path'
import { isPhotoName } from '../shared/photos'

// 로드맵의 판에 놓은 사진 — 한 장에 파일 하나. 판의 기록(board.json)에는 파일 이름만 적으므로 날마다 백업해도 사진은 복사하지 않는다.
// 어디에 둘지는 storage.ts 가 정한다. Electron 을 부르지 않으므로 test/ 에서 바로 시험한다.

const NAMES = /[0-9a-f-]{36}\.webp/g
const KEEP_NEW_MS = 24 * 60 * 60_000  // 방금 담은 사진은 판의 기록에 아직 안 적혔을 수 있다

// 못 쓰면 던진다 — 화면이 판에 놓지 않고 알린다
export function savePhoto(dir: string, name: string, bytes: Uint8Array): void {
  if (!isPhotoName(name) || !(bytes instanceof Uint8Array)) throw new TypeError('[photos] malformed photo')
  fs.mkdirSync(dir, { recursive: true })
  const tmp = join(dir, `${name}.tmp`)
  try {
    fs.writeFileSync(tmp, bytes, { flush: true })
    fs.renameSync(tmp, join(dir, name))
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

// data: 주소로 — 없는 사진이면 null
export function readPhoto(dir: string, name: string): string | null {
  if (!isPhotoName(name)) return null
  try {
    return `data:image/webp;base64,${fs.readFileSync(join(dir, name)).toString('base64')}`
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw err
  }
}

// 어느 기록에도 없는 사진을 지운다. records 는 판의 기록 파일들 (지금 것, 백업한 것, 깨져서 치워 둔 것).
// 하나라도 못 읽으면 던지고 아무것도 지우지 않는다. 깨진 파일에서도 이름은 찾는다
export function prunePhotos(dir: string, records: string[], now = Date.now()): void {
  if (!fs.existsSync(dir)) return
  const used = new Set(records.flatMap(path => fs.readFileSync(path, 'utf-8').match(NAMES) ?? []))
  for (const name of fs.readdirSync(dir)) {
    const path = join(dir, name)
    if (isPhotoName(name) && !used.has(name) && now - fs.statSync(path).mtimeMs > KEEP_NEW_MS) fs.rmSync(path, { force: true })
  }
}
