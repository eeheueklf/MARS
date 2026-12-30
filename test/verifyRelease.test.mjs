// 배포 검증 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  compareVersions, installerNames, checkVersionAgainst, checkConfig,
  checkLatestYml, checkAppUpdateYml, checkAsarEntries, releaseNotes, checkNotes, prepareDraft,
} from '../scripts/verify-release.mjs'

const pkg = (version, publish = {}) => ({
  version,
  productName: 'MARS',
  build: { productName: 'MARS', publish: { provider: 'github', owner: 'eeheueklf', repo: 'MARS', releaseType: 'draft', ...publish } },
})
const failed = (results) => results.filter((r) => !r.ok).map((r) => r.label)

// electron-builder 가 만드는 모양 그대로 dist/ 를 꾸민다
function fakeDist(version, { ymlVersion = version, url, size, sha, appUpdate } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'mars-dist-'))
  const exe = Buffer.from(`installer ${version}`)
  const realSha = createHash('sha512').update(exe).digest('base64')
  const name = `MARS-Setup-${version}.exe`
  writeFileSync(join(dir, `MARS Setup ${version}.exe`), exe)
  writeFileSync(join(dir, `MARS Setup ${version}.exe.blockmap`), 'x')
  writeFileSync(join(dir, 'latest.yml'), [
    `version: ${ymlVersion}`,
    'files:',
    `  - url: ${url ?? name}`,
    `    sha512: ${sha ?? realSha}`,
    `    size: ${size ?? exe.length}`,
    `path: ${url ?? name}`,
    `sha512: ${sha ?? realSha}`,
    "releaseDate: '2026-12-08T18:37:07.100Z'",
  ].join('\n') + '\n')
  mkdirSync(join(dir, 'win-unpacked', 'resources'), { recursive: true })
  writeFileSync(join(dir, 'win-unpacked', 'resources', 'app-update.yml'),
    appUpdate ?? 'owner: eeheueklf\nrepo: MARS\nprovider: github\nreleaseType: draft\nupdaterCacheDirName: mars-updater\n')
  return dir
}

test('버전 비교', () => {
  assert.ok(compareVersions('1.13.0', 'v1.12.0') > 0)
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  assert.equal(compareVersions('v1.14.3', '1.14.3'), 0)
  assert.ok(compareVersions('1.14.3', '1.15.0') < 0)
})

test('설치 파일 이름: dist 는 공백, GitHub 는 -', () => {
  assert.deepEqual(installerNames(pkg('1.13.0')), { local: 'MARS Setup 1.13.0.exe', remote: 'MARS-Setup-1.13.0.exe' })
})

test('이전 공개 릴리스보다 버전이 올라가야 한다', () => {
  assert.deepEqual(failed(checkVersionAgainst('1.13.0', 'v1.12.0')), [])
  assert.deepEqual(failed(checkVersionAgainst('1.0.0', null)), [])
  assert.equal(failed(checkVersionAgainst('1.13.0', 'v1.13.0')).length, 1) // 같은 버전 다시 배포
  assert.equal(failed(checkVersionAgainst('1.9.0', 'v1.18.0')).length, 1) // c1e2977 의 1.18.0 같은 오타 뒤
  assert.equal(failed(checkVersionAgainst('1.13', 'v1.12.0')).length, 1)
})

test('릴리스 설명: CHANGELOG 의 버전 제목 한 줄이 있어야 한다', () => {
  const log = '# 바뀐 내용\r\n\r\n## v1.19.0 연 보기, 화면 정리\r\n\r\n- 연 보기 추가\r\n- 단축키 제거\r\n\r\n## v1.18.0 영어 지원\r\n\r\n## v1.17.0\r\n- 요약 없음\r\n'
  assert.deepEqual(releaseNotes('1.19.0', log), {
    title: 'v1.19.0 연 보기, 화면 정리',
    body: '연 보기, 화면 정리\n\n- 연 보기 추가\n- 단축키 제거',
  })
  assert.deepEqual(releaseNotes('1.18.0', log), { title: 'v1.18.0 영어 지원', body: '영어 지원' })
  assert.deepEqual(failed(checkNotes(pkg('1.19.0'), log)), [])
  assert.equal(failed(checkNotes(pkg('1.17.0'), log)).length, 1) // 제목에 요약이 없음
  assert.equal(failed(checkNotes(pkg('1.1.0'), log)).length, 1) // 1.19.0·1.18.0 을 1.1.0 으로 잘못 읽지 않는다
  assert.equal(failed(checkNotes(pkg('1.20.0'), null)).length, 1) // CHANGELOG.md 없음
})

test('배포 대상은 설치된 앱이 보는 저장소, 초안으로', () => {
  assert.deepEqual(failed(checkConfig(pkg('1.13.0'), { version: '1.13.0', packages: { '': { version: '1.13.0' } } })), [])
  assert.equal(failed(checkConfig(pkg('1.13.0', { repo: 'mars' }))).length, 1)
  assert.equal(failed(checkConfig(pkg('1.13.0', { releaseType: 'release' }))).length, 1)
  assert.equal(failed(checkConfig(pkg('1.13.0'), { version: '1.12.0', packages: { '': { version: '1.12.0' } } })).length, 1)
})

test('latest.yml 이 설치 파일과 맞으면 통과', async () => {
  assert.deepEqual(failed(await checkLatestYml(pkg('1.13.0'), fakeDist('1.13.0'))), [])
})

test('latest.yml 이 설치 파일과 어긋나면 잡는다', async () => {
  assert.deepEqual(failed(await checkLatestYml(pkg('1.13.0'), fakeDist('1.13.0', { ymlVersion: '1.12.0' }))), ['latest.yml 버전'])
  assert.deepEqual(failed(await checkLatestYml(pkg('1.13.0'), fakeDist('1.13.0', { url: 'MARS Setup 1.13.0.exe' }))), ['latest.yml 파일 이름'])
  assert.deepEqual(failed(await checkLatestYml(pkg('1.13.0'), fakeDist('1.13.0', { size: 1 }))), ['설치 파일 크기'])
  assert.deepEqual(failed(await checkLatestYml(pkg('1.13.0'), fakeDist('1.13.0', { sha: 'AAAA' }))), ['설치 파일 sha512'])
  // package.json 은 올렸는데 다시 빌드하지 않은 dist
  assert.ok(failed(await checkLatestYml(pkg('1.14.0'), fakeDist('1.13.0'))).includes('latest.yml 버전'))
})

test('앱의 업데이트 주소', () => {
  assert.deepEqual(failed(checkAppUpdateYml(fakeDist('1.13.0'))), [])
  const wrong = fakeDist('1.13.0', { appUpdate: 'owner: eeheueklf\nrepo: mars\nprovider: github\n' })
  assert.deepEqual(failed(checkAppUpdateYml(wrong)), ['앱의 업데이트 주소'])
})

test('app.asar 에 .env·.claude 가 실리면 잡는다', () => {
  const ok = ['\\out', '\\out\\main\\index.js', '\\resources\\icon.ico', '\\node_modules\\electron-updater', '\\package.json']
  assert.deepEqual(failed(checkAsarEntries(ok)), [])
  assert.deepEqual(failed(checkAsarEntries(ok.map((p) => p.replace(/\\/g, '/')))), [])
  // 1.13.0 설치본에 실제로 들어 있던 것들
  const leaked = checkAsarEntries([...ok, '\\.env', '\\.claude', '\\.claude\\prompt.md', '\\src\\main\\index.ts'])
  assert.equal(leaked[0].ok, false)
  assert.match(leaked[0].detail, /\.env, \.claude, src/)
})

// GitHub 대신 목록을 들고 있는 gh. 만든 초안은 lag 번 물은 뒤부터 목록에 보인다
function fakeGh(releases, lag = 0) {
  let created = 0
  let hidden = null
  const run = (...args) => {
    if (args.includes('draft=true')) {
      created++
      hidden = { tag_name: args.find((a) => a.startsWith('tag_name=')).slice(9), draft: true }
      return '{}'
    }
    if (hidden && lag-- <= 0) {
      releases.push(hidden)
      hidden = null
    }
    return JSON.stringify(releases)
  }
  return { run, created: () => created }
}

test('올리기 전에 초안을 하나만 만들어 둔다', async () => {
  const published = { tag_name: 'v1.26.0', draft: false }
  const none = fakeGh([published], 3)
  assert.deepEqual(failed(await prepareDraft(pkg('1.27.0'), none.run, 0)), [])
  assert.equal(none.created(), 1)

  const left = fakeGh([{ tag_name: 'v1.27.0', draft: true }, published]) // 멈췄던 배포가 남긴 초안은 다시 쓴다
  assert.deepEqual(failed(await prepareDraft(pkg('1.27.0'), left.run, 0)), [])
  assert.equal(left.created(), 0)

  const two = fakeGh([{ tag_name: 'v1.27.0', draft: true }, { tag_name: 'v1.27.0', draft: true }])
  assert.equal(failed(await prepareDraft(pkg('1.27.0'), two.run, 0)).length, 1)
  assert.equal(failed(await prepareDraft(pkg('1.26.0'), fakeGh([published]).run, 0)).length, 1) // 이미 공개한 버전
  assert.equal(failed(await prepareDraft(pkg('1.27.0'), fakeGh([], 99).run, 0)).length, 1) // 끝내 안 보임
})
