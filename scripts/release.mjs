import { execFileSync, execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  UPDATE_FEED, readPackage, report,
  checkGit, checkVersion, checkNotes, checkConfig, checkArtifacts, prepareDraft, checkDraft, checkPublished,
  readChangelog, releaseNotes,
} from './verify-release.mjs'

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

const pkg = readPackage()
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
const dist = resolve('dist')
const tag = `v${pkg.version}`
const repo = `${UPDATE_FEED.owner}/${UPDATE_FEED.repo}`

function mustPass(title, results, hint) {
  if (report(title, results)) return
  console.error(`\n${title} 검증 실패 — 배포를 멈춥니다.${hint ? `\n${hint}` : ''}`)
  process.exit(1)
}

// 1. 빌드 전: main 의 깨끗한 커밋인지, 버전을 올렸는지, 릴리스 설명을 적었는지, 배포 설정이 맞는지
const changelog = readChangelog()
mustPass('배포 전 확인', [...checkGit(), ...(await checkVersion(pkg)), ...checkNotes(pkg, changelog), ...checkConfig(pkg, lock)])
const notes = releaseNotes(pkg.version, changelog)

// 2. 빌드하고 초안 릴리스로 올린다 (releaseType: draft — 아직 설치된 앱에는 안 보인다)
const draftHint = `초안은 공개되지 않았습니다. 지우려면: gh release delete ${tag} -R ${repo} --cleanup-tag --yes`
execSync('electron-vite build', { stdio: 'inherit' })
mustPass('올릴 초안', await prepareDraft(pkg), draftHint)
execSync('electron-builder --publish always', {
  stdio: 'inherit',
  env: { ...process.env, GH_TOKEN: token },
})

// 3. 산출물과 올라간 초안이 맞는지
mustPass('빌드 산출물', await checkArtifacts(pkg, dist), draftHint)
mustPass('올라간 초안', checkDraft(pkg, dist), draftHint)

// 4. 제목·설명을 붙여 공개 — 이때부터 설치된 앱이 받는다
execFileSync('gh', ['release', 'edit', tag, '-R', repo, '--title', notes.title, '--notes', notes.body, '--draft=false', '--latest'], { stdio: 'inherit' })

// 5. 설치된 앱이 보는 주소로 확인 (GitHub 쪽 반영이 늦을 수 있어 잠시 재시도)
let results = []
for (let i = 0; i < 8; i++) {
  results = await checkPublished(pkg, dist)
  if (results.every((r) => r.ok)) break
  await new Promise((r) => setTimeout(r, 15_000))
}
mustPass('공개된 릴리스', results, '공개는 됐습니다. 위 항목을 직접 확인하세요.')
console.log(`\n${tag} 배포 완료`)
