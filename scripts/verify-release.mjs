// 배포 전후 검증 — `npm run verify-release`
//
//   (옵션 없음)   배포 전 전체: git 상태·버전·릴리스 설명 + dist/ 산출물
//   --artifacts   dist/ 산출물만 (CI 에서 씀)
//   --published   배포된 릴리스를 설치된 앱이 보는 그대로 확인
//
// `npm run release` 는 이 검사들을 순서대로 부른다 (scripts/release.mjs).
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import yaml from 'js-yaml'
import asar from '@electron/asar'

// 이미 설치된 앱들은 app-update.yml 에 적힌 이 저장소만 본다. 여기를 바꾸면
// 기존 사용자는 새 버전을 영영 못 받으므로, 설정이 이와 다르면 실패시킨다.
export const UPDATE_FEED = { provider: 'github', owner: 'eeheueklf', repo: 'MARS' }

// app.asar 최상위에 들어가도 되는 것. 나머지(.env, .claude/, src/ …)는 배포 파일에 실리면 안 된다.
const ASAR_ALLOWED_TOP = new Set(['out', 'resources', 'node_modules', 'package.json'])

const feedBase = `https://github.com/${UPDATE_FEED.owner}/${UPDATE_FEED.repo}`

// ── 작은 도구 ──────────────────────────────────────────────

const pass = (label, detail = '') => ({ ok: true, label, detail })
const fail = (label, detail) => ({ ok: false, label, detail })

export function compareVersions(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number)
  const pb = String(b).replace(/^v/, '').split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0)
  }
  return 0
}

export function readPackage(root = '.') {
  return JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
}

// electron-builder 기본 이름: dist 에는 "MARS Setup 1.2.3.exe", GitHub 에는 공백이 '-' 로 바뀌어 올라간다
export function installerNames(pkg) {
  const local = `${pkg.build?.productName ?? pkg.productName} Setup ${pkg.version}.exe`
  return { local, remote: local.replace(/ /g, '-') }
}

export async function sha512Base64(file) {
  const hash = createHash('sha512')
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest('base64')
}

// ── 설정 ───────────────────────────────────────────────────

export function checkConfig(pkg, lock) {
  const out = []
  const pub = pkg.build?.publish ?? {}
  const feedOk = pub.provider === UPDATE_FEED.provider && pub.owner === UPDATE_FEED.owner && pub.repo === UPDATE_FEED.repo
  out.push(feedOk
    ? pass('배포 대상이 설치된 앱의 업데이트 주소와 같음', `${pub.owner}/${pub.repo}`)
    : fail('배포 대상이 설치된 앱의 업데이트 주소와 같음', `package.json build.publish = ${pub.provider} ${pub.owner}/${pub.repo}, 설치된 앱은 ${UPDATE_FEED.owner}/${UPDATE_FEED.repo} 를 봄`))
  out.push(pub.releaseType === 'draft'
    ? pass('초안으로 올린 뒤 검증하고 공개', 'releaseType: draft')
    : fail('초안으로 올린 뒤 검증하고 공개', `releaseType 이 ${pub.releaseType} — 설치 파일이 다 올라가기 전에 공개돼 업데이트 확인이 실패할 수 있음`))
  if (lock) {
    out.push(lock.version === pkg.version && lock.packages?.['']?.version === pkg.version
      ? pass('package-lock.json 버전이 같음', pkg.version)
      : fail('package-lock.json 버전이 같음', `package.json ${pkg.version}, package-lock.json ${lock.version}`))
  }
  return out
}

// ── git ────────────────────────────────────────────────────

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

// 배포본은 main 에 병합된 코드여야 한다 (1.12.0 은 병합 안 된 브랜치에서 배포됐다)
export function checkGit() {
  const out = []
  const dirty = git('status', '--porcelain')
  out.push(dirty
    ? fail('작업 폴더가 깨끗함', `커밋 안 한 변경이 배포본에 섞임:\n${dirty}`)
    : pass('작업 폴더가 깨끗함'))
  try {
    git('fetch', '--quiet', 'origin', 'main')
    // 커밋이 아니라 내용(tree)을 비교한다: 병합 직전 브랜치 커밋에서 빌드해도 내용이 같으면 된다
    const head = git('rev-parse', 'HEAD^{tree}')
    const main = git('rev-parse', 'origin/main^{tree}')
    out.push(head === main
      ? pass('origin/main 과 같은 코드', git('rev-parse', '--short', 'HEAD'))
      : fail('origin/main 과 같은 코드', `HEAD ${git('rev-parse', '--short', 'HEAD')} (${git('rev-parse', '--abbrev-ref', 'HEAD')}) 의 내용이 origin/main 과 다름 — main 에 병합하고 main 에서 배포`))
  } catch (e) {
    out.push(fail('origin/main 과 같은 코드', e.message))
  }
  return out
}

// ── 버전 ───────────────────────────────────────────────────

// 설치된 앱(electron-updater)과 같은 방법으로 최신 공개 릴리스를 묻는다
export async function latestPublishedTag(fetchFn = fetch) {
  const res = await fetchFn(`${feedBase}/releases/latest`, { headers: { Accept: 'application/json' } })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`${feedBase}/releases/latest → HTTP ${res.status}`)
  return (await res.json()).tag_name
}

export function checkVersionAgainst(version, latestTag) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) return [fail('버전 형식', `"${version}" 은 x.y.z 가 아님`)]
  if (latestTag == null) return [pass('이전 릴리스보다 높은 버전', `${version} (공개 릴리스 없음)`)]
  return [compareVersions(version, latestTag) > 0
    ? pass('이전 릴리스보다 높은 버전', `${latestTag} → ${version}`)
    : fail('이전 릴리스보다 높은 버전', `package.json ${version} 이 최신 공개 릴리스 ${latestTag} 보다 높지 않음 — 설치된 앱이 업데이트로 보지 않음`)]
}

export async function checkVersion(pkg, fetchFn = fetch) {
  try {
    return checkVersionAgainst(pkg.version, await latestPublishedTag(fetchFn))
  } catch (e) {
    return [fail('이전 릴리스보다 높은 버전', e.message)]
  }
}

// ── 릴리스 설명 ────────────────────────────────────────────

export function readChangelog(root = '.') {
  const file = join(root, 'CHANGELOG.md')
  return existsSync(file) ? readFileSync(file, 'utf8') : null
}

// CHANGELOG.md 의 "## v1.2.3 한 줄 요약" 이 GitHub 릴리스 제목이, 요약과 그 아래 줄들이 본문이 된다
export function releaseNotes(version, changelog) {
  const lines = (changelog ?? '').split(/\r?\n/)
  const head = `## v${version}`
  const start = lines.findIndex((l) => l === head || l.startsWith(`${head} `))
  if (start < 0) return null
  const summary = lines[start].slice(head.length).trim()
  if (!summary) return null
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((l) => l.startsWith('## '))
  const details = (end < 0 ? rest : rest.slice(0, end)).join('\n').trim()
  return { title: `v${version} ${summary}`, body: details ? `${summary}\n\n${details}` : summary }
}

export function checkNotes(pkg, changelog) {
  const notes = releaseNotes(pkg.version, changelog)
  return [notes
    ? pass('릴리스 설명 한 줄', notes.title)
    : fail('릴리스 설명 한 줄', `CHANGELOG.md 에 "## v${pkg.version} 한 줄 요약" 이 없음 — 릴리스에 버전 숫자만 보이게 됨`)]
}

// ── dist/ 산출물 ───────────────────────────────────────────

// latest.yml 이 실제 설치 파일과 맞는지: 업데이트가 받는 파일 이름, 크기, sha512
export async function checkLatestYml(pkg, distDir) {
  const out = []
  const ymlPath = join(distDir, 'latest.yml')
  if (!existsSync(ymlPath)) return [fail('latest.yml 있음', `${ymlPath} 없음 — 먼저 빌드`)]
  const info = yaml.load(readFileSync(ymlPath, 'utf8'))
  const { local, remote } = installerNames(pkg)
  const exe = join(distDir, local)

  out.push(info.version === pkg.version
    ? pass('latest.yml 버전', info.version)
    : fail('latest.yml 버전', `latest.yml ${info.version}, package.json ${pkg.version}`))

  const file = info.files?.[0]
  if (info.files?.length !== 1 || !file) {
    out.push(fail('latest.yml 파일 목록', `files 가 1개가 아님: ${JSON.stringify(info.files)}`))
    return out
  }
  out.push(file.url === remote && info.path === remote
    ? pass('latest.yml 파일 이름', remote)
    : fail('latest.yml 파일 이름', `url ${file.url}, path ${info.path}, 올라갈 이름 ${remote}`))
  out.push(info.sha512 === file.sha512
    ? pass('latest.yml 안의 sha512 두 곳이 같음')
    : fail('latest.yml 안의 sha512 두 곳이 같음', `${info.sha512} ≠ ${file.sha512}`))

  if (!existsSync(exe)) {
    out.push(fail('설치 파일 있음', `${exe} 없음`))
    return out
  }
  const size = statSync(exe).size
  out.push(size === file.size
    ? pass('설치 파일 크기', `${size}`)
    : fail('설치 파일 크기', `latest.yml ${file.size}, 실제 ${size}`))
  const sha = await sha512Base64(exe)
  out.push(sha === file.sha512
    ? pass('설치 파일 sha512')
    : fail('설치 파일 sha512', `latest.yml ${file.sha512}, 실제 ${sha} — 받은 업데이트가 검증에 실패함`))
  out.push(existsSync(`${exe}.blockmap`)
    ? pass('blockmap 있음')
    : fail('blockmap 있음', `${exe}.blockmap 없음`))
  return out
}

// 빌드된 앱이 업데이트를 물을 주소 (resources/app-update.yml)
export function checkAppUpdateYml(distDir) {
  const p = join(distDir, 'win-unpacked', 'resources', 'app-update.yml')
  if (!existsSync(p)) return [fail('앱의 업데이트 주소', `${p} 없음`)]
  const cfg = yaml.load(readFileSync(p, 'utf8'))
  const ok = cfg.provider === UPDATE_FEED.provider && cfg.owner === UPDATE_FEED.owner && cfg.repo === UPDATE_FEED.repo
  return [ok
    ? pass('앱의 업데이트 주소', `${cfg.owner}/${cfg.repo}`)
    : fail('앱의 업데이트 주소', `app-update.yml 이 ${cfg.provider} ${cfg.owner}/${cfg.repo} 를 가리킴, 와야 할 곳 ${UPDATE_FEED.owner}/${UPDATE_FEED.repo}`)]
}

// 최상위 항목만 본다 — asar 목록은 OS 에 따라 \ 또는 / 로 시작한다
export function checkAsarEntries(entries) {
  const extra = [...new Set(entries.map((e) => e.split(/[\\/]/).filter(Boolean)[0]))]
    .filter((top) => top && !ASAR_ALLOWED_TOP.has(top))
  return [extra.length === 0
    ? pass('app.asar 에 앱 파일만 들어감')
    : fail('app.asar 에 앱 파일만 들어감', `배포 파일에 실리면 안 되는 항목: ${extra.join(', ')} — package.json build.files 확인`)]
}

export function checkAsar(pkg, distDir) {
  const p = join(distDir, 'win-unpacked', 'resources', 'app.asar')
  if (!existsSync(p)) return [fail('app.asar 있음', `${p} 없음`)]
  const out = checkAsarEntries(asar.listPackage(p))
  const inner = JSON.parse(asar.extractFile(p, 'package.json').toString('utf8'))
  out.push(inner.version === pkg.version
    ? pass('app.asar 안의 버전', inner.version)
    : fail('app.asar 안의 버전', `app.asar ${inner.version}, package.json ${pkg.version} — 예전 빌드가 남아 있음`))
  return out
}

export async function checkArtifacts(pkg, distDir) {
  return [
    ...(await checkLatestYml(pkg, distDir)),
    ...checkAppUpdateYml(distDir),
    ...checkAsar(pkg, distDir),
  ]
}

// ── 올라간 릴리스 ──────────────────────────────────────────

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 1 << 20 })

// electron-builder 26 은 파일을 동시에 올리면서 초안을 둘 만들기도 한다 (1.27.0 이 그렇게 멈췄다).
// 초안이 이미 있으면 거기에 올리므로 하나를 먼저 만들고, 목록에 보일 때까지 기다린다.
export async function prepareDraft(pkg, ghFn = gh, waitMs = 2000) {
  const tag = `v${pkg.version}`
  const path = `repos/${UPDATE_FEED.owner}/${UPDATE_FEED.repo}/releases`
  const find = () => JSON.parse(ghFn('api', path)).filter((r) => r.tag_name === tag)
  let found = find()
  if (found.length === 0) {
    ghFn('api', path, '-f', `tag_name=${tag}`, '-f', `name=${pkg.version}`, '-F', 'draft=true')
    for (let i = 0; i < 10 && found.length === 0; i++) {
      await new Promise((r) => setTimeout(r, waitMs))
      found = find()
    }
  }
  const label = '올릴 초안이 하나 있음'
  if (found.length !== 1) return [fail(label, `${tag} 릴리스가 ${found.length}개`)]
  return [found[0].draft ? pass(label, tag) : fail(label, `${tag} 가 이미 공개돼 있음`)]
}

// 공개하기 전 초안: 올라간 파일이 dist/ 와 같은지
export function checkDraft(pkg, distDir) {
  const tag = `v${pkg.version}`
  const repo = `${UPDATE_FEED.owner}/${UPDATE_FEED.repo}`
  const releases = JSON.parse(gh('api', `repos/${repo}/releases`))
  const rel = releases.find((r) => r.tag_name === tag)
  if (!rel) return [fail('초안 릴리스 있음', `${repo} 에 ${tag} 가 없음`)]
  const out = [rel.draft ? pass('초안 릴리스 있음', tag) : fail('초안 릴리스 있음', `${tag} 가 이미 공개돼 있음`)]

  const { local, remote } = installerNames(pkg)
  const want = new Map([
    [remote, join(distDir, local)],
    [`${remote}.blockmap`, join(distDir, `${local}.blockmap`)],
    ['latest.yml', join(distDir, 'latest.yml')],
  ])
  const assets = new Map(rel.assets.map((a) => [a.name, a]))
  for (const [name, file] of want) {
    const a = assets.get(name)
    const size = existsSync(file) ? statSync(file).size : -1
    out.push(a && a.size === size
      ? pass(`올라간 ${name}`, `${size}`)
      : fail(`올라간 ${name}`, a ? `올라간 크기 ${a.size}, dist ${size}` : '없음'))
  }
  const extra = [...assets.keys()].filter((n) => !want.has(n))
  if (extra.length) out.push(fail('올라간 파일이 세 개뿐', `그 밖의 파일: ${extra.join(', ')}`))

  const yml = assets.get('latest.yml')
  if (yml) {
    const body = gh('api', '-H', 'Accept: application/octet-stream', `repos/${repo}/releases/assets/${yml.id}`)
    out.push(body === readFileSync(join(distDir, 'latest.yml'), 'utf8')
      ? pass('올라간 latest.yml 내용이 dist 와 같음')
      : fail('올라간 latest.yml 내용이 dist 와 같음', '내용이 다름'))
  }
  return out
}

// 공개된 뒤: 설치된 앱이 따라가는 주소를 그대로 밟는다
export async function checkPublished(pkg, distDir, fetchFn = fetch) {
  const out = []
  const tag = `v${pkg.version}`
  try {
    const latest = await latestPublishedTag(fetchFn)
    out.push(latest === tag
      ? pass('releases/latest 가 새 버전', tag)
      : fail('releases/latest 가 새 버전', `${feedBase}/releases/latest → ${latest}`))

    const ymlUrl = `${feedBase}/releases/download/${tag}/latest.yml`
    const res = await fetchFn(ymlUrl)
    const body = res.ok ? await res.text() : null
    out.push(body === readFileSync(join(distDir, 'latest.yml'), 'utf8')
      ? pass('공개된 latest.yml 이 dist 와 같음')
      : fail('공개된 latest.yml 이 dist 와 같음', res.ok ? '내용이 다름' : `${ymlUrl} → HTTP ${res.status}`))

    const { remote } = installerNames(pkg)
    const exeUrl = `${feedBase}/releases/download/${tag}/${remote}`
    const head = await fetchFn(exeUrl, { method: 'HEAD' })
    const size = Number(head.headers.get('content-length'))
    const want = yaml.load(readFileSync(join(distDir, 'latest.yml'), 'utf8')).files[0].size
    out.push(head.ok && size === want
      ? pass('설치 파일을 받을 수 있음', `${size}`)
      : fail('설치 파일을 받을 수 있음', `${exeUrl} → HTTP ${head.status}, 크기 ${size} (기대 ${want})`))
  } catch (e) {
    out.push(fail('공개된 릴리스 확인', e.message))
  }
  return out
}

// ── 출력 ───────────────────────────────────────────────────

export function report(title, results) {
  console.log(`\n${title}`)
  for (const r of results) {
    console.log(`  ${r.ok ? '✓' : '✗'} ${r.label}${r.detail ? ` — ${r.detail}` : ''}`)
  }
  return results.every((r) => r.ok)
}

async function main() {
  const args = new Set(process.argv.slice(2))
  const pkg = readPackage()
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  const dist = resolve('dist')
  let ok = true
  if (args.has('--published')) {
    ok = report('공개된 릴리스', await checkPublished(pkg, dist))
  } else {
    if (!args.has('--artifacts')) {
      ok = report('git', checkGit()) && ok
      ok = report('버전', [...(await checkVersion(pkg)), ...checkNotes(pkg, readChangelog())]) && ok
    }
    ok = report('설정', checkConfig(pkg, lock)) && ok
    ok = report('dist/ 산출물', await checkArtifacts(pkg, dist)) && ok
  }
  console.log(ok ? '\n검증 통과' : '\n검증 실패')
  process.exit(ok ? 0 : 1)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main()
