import { execSync } from 'node:child_process'

// 배포용 토큰은 파일에 적어 두지 않고 GitHub CLI 로그인(gh auth login)에서 꺼내 쓴다.
// GH_TOKEN 을 직접 넣어 두었으면 그쪽을 쓴다.
let token = process.env.GH_TOKEN
if (!token) {
  try {
    token = execSync('gh auth token', { encoding: 'utf8' }).trim()
  } catch {
    console.error('GitHub 로그인이 필요합니다: gh auth login')
    process.exit(1)
  }
}

if (process.argv.includes('--check')) {
  console.log('토큰 확인됨 — 배포할 수 있습니다')
  process.exit(0)
}

execSync('electron-vite build && electron-builder --publish always', {
  stdio: 'inherit',
  env: { ...process.env, GH_TOKEN: token },
})
