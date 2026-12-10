import path from 'path'

// 요약에 쓸 claude 실행 파일을 찾는다 (claudeSummary.ts 가 쓴다). Electron 을 부르지 않아 test/ 에서 바로 시험한다.
// 못 찾으면 'claude' — PATH 에서 찾게 맡긴다.
//
// 굳이 찾는 이유 (Windows):
// - 바로가기로 켠 앱은 PATH 가 짧을 수 있다 → 기본 설치 위치를 직접 본다.
// - npm 으로 설치하면 PATH 에는 claude.cmd 만 있는데, 셸 없이 실행(spawn)하면 .cmd 는 찾지 못한다.
//   그 .cmd 가 부르는 실행 파일(패키지 안의 bin/claude.exe)을 직접 고른다.
export type FindClaudeOptions = {
  platform: string
  home: string
  env: Record<string, string | undefined>
  exists: (file: string) => boolean
}

export function findClaude({ platform, home, env, exists }: FindClaudeOptions): string {
  const win = platform === 'win32'
  const p = win ? path.win32 : path.posix
  const exe = win ? 'claude.exe' : 'claude'

  // 1. 기본 설치 위치
  const local = p.join(home, '.local', 'bin', exe)
  if (exists(local)) return local

  // 2. PATH 의 실행 파일
  const dirs = (env.PATH ?? env.Path ?? '').split(p.delimiter).filter(Boolean)
  for (const dir of dirs) {
    const file = p.join(dir, exe)
    if (exists(file)) return file
  }

  // 3. npm 전역 설치 — PATH 에 없어도 기본 위치(%APPDATA%\npm)는 본다
  if (win) {
    const npmDirs = env.APPDATA ? [...dirs, p.join(env.APPDATA, 'npm')] : dirs
    for (const dir of npmDirs) {
      const file = p.join(dir, 'node_modules', '@anthropic-ai', 'claude-code', 'bin', exe)
      if (exists(p.join(dir, 'claude.cmd')) && exists(file)) return file
    }
  }
  return 'claude'
}
