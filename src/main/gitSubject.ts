import { execFile } from 'child_process'
import fs from 'fs'
import { delimiter, isAbsolute, join } from 'path'

// 작업 폴더에서 그 시간에 만든 커밋의 제목 — 코딩 작업 제안의 이름 재료 (세션 제목이 없을 때).
// git 은 절대 경로로 찾은 것만, 셸 없이 인자 배열로 실행한다. git 이 없거나 저장소가 아니거나 오래 걸리면 null.

const TIMEOUT_MS = 3000

// PATH 의 절대 경로 폴더에서만 찾는다 (작업 폴더·상대 경로에 놓인 프로그램은 실행하지 않는다).
// winDir: PATH 에 없을 때 찾아볼 Program Files 아래 폴더
const found = new Map<string, string | null>()
export function findProgram(name: string, winDir: string): string | null {
  const known = found.get(name)
  if (known) return known
  const win = process.platform === 'win32'
  const dirs = (process.env.PATH ?? '').split(delimiter)
  if (win) dirs.push(join(process.env.ProgramFiles ?? 'C:\\Program Files', winDir))
  let path: string | null = null
  for (const dir of dirs) {
    if (!dir || !isAbsolute(dir)) continue
    const p = join(dir, win ? `${name}.exe` : name)
    try {
      if (fs.statSync(p).isFile()) { path = p; break }
    } catch { /* 없는 폴더 */ }
  }
  found.set(name, path)
  return path
}
export const findGit = (): string | null => findProgram('git', join('Git', 'cmd'))

// git 이 읽는 날짜 — 초까지의 UTC
const gitDate = (ms: number) => new Date(ms).toISOString().slice(0, 19) + 'Z'

// cwd 에서 git 을 실행한 출력 — 못 하면 null
function runGit(cwd: string, args: string[]): Promise<string | null> {
  return new Promise(resolve => {
    const git = findGit()
    let isDir = false
    try { isDir = isAbsolute(cwd) && fs.statSync(cwd).isDirectory() } catch { /* 지워진 폴더 */ }
    if (!git || !isDir) return resolve(null)
    execFile(git, [
      '--no-pager',
      '-c', 'core.fsmonitor=false',  // 저장소 설정이 다른 프로그램을 띄우지 않게
      ...args,
    ], {
      cwd,
      timeout: TIMEOUT_MS,
      windowsHide: true,
      maxBuffer: 64 * 1024,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    }, (err, stdout) => resolve(err ? null : String(stdout)))
  })
}

// cwd 의 저장소에서 startMs ~ endMs 에 만든 커밋 가운데 마지막 것의 제목
export async function commitSubject(cwd: string, startMs: number, endMs: number): Promise<string | null> {
  const out = await runGit(cwd, [
    'log', '-n', '1', '--no-merges', '--no-show-signature', '--format=%s',
    `--since=${gitDate(startMs)}`, `--until=${gitDate(endMs)}`,
  ])
  return out?.split('\n')[0].trim() || null
}

// cwd 의 저장소에 적힌 원격 주소들 — 설정만 읽고 접속하지 않는다
export async function remoteUrls(cwd: string): Promise<string[]> {
  const out = await runGit(cwd, ['config', '--get-regexp', '^remote\\..*\\.url$'])
  return (out ?? '').split('\n').map(line => line.slice(line.indexOf(' ') + 1).trim()).filter(Boolean)
}
