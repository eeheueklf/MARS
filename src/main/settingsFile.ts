import fs from 'fs'
import { join } from 'path'
import { sanitizeSettings, settingsFromLegacy, type Settings } from '../shared/settings'
import { readJsonFile, writeJsonSync } from './jsonFile'

// 파일이 없을 때에만 이전 형식에서 옮긴다. 잠금·손상·지원하지 않는 버전이면
// 설정을 덮어쓰거나 기록 읽기를 시작하지 않고, 호출자가 사용자에게 알린다.
export function loadSettings(dir: string): Settings {
  const path = join(dir, 'settings.json')
  const r = readJsonFile(path)
  if (r.state !== 'missing') {
    if (r.state !== 'ok' || (r.value as { version?: unknown } | null)?.version !== 1) {
      throw new Error(`[settings] invalid or unsupported ${path}`)
    }
    return sanitizeSettings(r.value)
  }
  const legacy = (name: string) => {
    const file = join(dir, name)
    const old = readJsonFile(file)
    if (old.state === 'corrupt') throw new Error(`[settings] invalid ${file}`)
    return old.state === 'ok' ? old.value : undefined
  }
  const next = settingsFromLegacy({
    theme: legacy('theme.json'), colors: legacy('colors.json'),
    view: legacy('view.json'), activity: legacy('claude-activity.json'),
  })
  fs.mkdirSync(dir, { recursive: true })
  if (!writeJsonSync(path, next)) throw new Error(`[settings] migration failed ${path}`)
  for (const name of ['theme.json', 'colors.json', 'view.json']) {
    try { fs.rmSync(join(dir, name), { force: true }) } catch (err) { console.error('[settings] cleanup failed', err) }
  }
  return next
}
