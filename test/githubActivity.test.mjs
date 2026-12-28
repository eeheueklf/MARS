// GitHub 의 커밋·PR 시각에서 작업 구간 어림하기, 그리고 읽기(createGithub)
import test from 'node:test'
import assert from 'node:assert/strict'
import { githubRepo, githubSegments } from '../src/main/githubActivity.ts'
import { createGithub, GithubError } from '../src/main/github.ts'

const at = (hm, day = 24) => new Date(`2026-12-${day}T${hm}:00`).getTime()
const NOW = at('23:00')
let n = 0
const commit = (hm, extra = {}) => ({ sha: `s${n++}`, t: at(hm), login: 'claude', bot: false, merge: false, ...extra })
const pull = (number, commits, extra = {}) => ({ repo: 'me/MARS', number, title: `PR ${number}`, createdMs: commits[0]?.t ?? NOW, commits, ...extra })
const segs = (pulls, { now = NOW, handled = {}, projects = [], repos = [] } = {}) => githubSegments(pulls, 'me', now, handled, projects, () => repos)
const times = list => list.map(s => `${s.start}-${s.end}`)
const project = (from, to, extra = {}) => ({
  folder: 'C--Users-me-code-mars', label: 'mars', prompts: [{ key: from, t: at(from), text: '고쳐줘' }], replies: [at(to)], ...extra,
})

test('첫 커밋 20분 앞부터 마지막 커밋까지, 45분 넘게 떨어지면 나눈다', () => {
  const out = segs([pull(1, [commit('10:00'), commit('10:45')]), pull(2, [commit('12:00')])])
  assert.deepEqual(times(out), ['09:40-10:45', '11:40-12:00'])
  assert.deepEqual(out[0].names, [{ name: 'PR 1', project: 'MARS', prompts: 2, url: 'https://github.com/me/MARS/pull/1' }])
  assert.equal(out[0].id, `github:me/MARS@${at('10:00')}+github:me/MARS@${at('10:45')}`)
})

test('PR 을 연 시각은 구간을 늘리기만 한다', () => {
  assert.deepEqual(times(segs([pull(1, [commit('10:00')], { createdMs: at('10:12') })])), ['09:40-10:12'])
  assert.deepEqual(times(segs([pull(1, [commit('10:00')], { createdMs: at('15:00') })])), ['09:40-10:00'])
  assert.deepEqual(segs([pull(1, [], { createdMs: at('10:00') })]), [])
})

test('쌓아 올린 PR 의 같은 커밋은 먼저 연 PR 것으로 한 번만, 합친 커밋과 남의 커밋은 뺀다', () => {
  const c = commit('10:00')
  const out = segs([
    pull(2, [c, commit('10:10'), commit('13:00', { merge: true })]),
    pull(1, [c, commit('15:00', { login: 'someone' })]),
  ])
  assert.deepEqual(times(out), ['09:40-10:10'])
  assert.deepEqual(out[0].names.map(x => x.name), ['PR 1', 'PR 2'])
})

test('내 커밋, 봇, 계정을 모르는 커밋은 넣는다', () => {
  for (const extra of [{ login: 'Me' }, { login: 'x[bot]', bot: true }, { login: null }]) {
    assert.equal(segs([pull(1, [commit('10:00', extra)])]).length, 1)
  }
})

test('저장소마다 따로, 자정에서 나눈다', () => {
  assert.equal(segs([pull(1, [commit('10:00')]), pull(1, [commit('10:05')], { repo: 'me/blog' })]).length, 2)
  const out = segs([pull(1, [commit('23:50', { t: at('23:50', 23) }), commit('00:10')])])
  assert.deepEqual(out.map(s => `${s.date} ${s.start}-${s.end}`), ['2026-12-23 23:30-23:50', '2026-12-24 00:00-00:10'])
})

test('아직 이어지고 있을 수 있으면 내지 않는다', () => {
  const p = [pull(1, [commit('10:00')])]
  assert.equal(segs(p, { now: at('10:44') }).length, 0)
  assert.equal(segs(p, { now: at('10:45') }).length, 1)
})

test('확정·무시한 커밋은 다시 내지 않고, 뒤에 붙은 새 커밋은 그 뒤부터 낸다', () => {
  const p = pull(1, [commit('10:00'), commit('10:10')])
  const handled = Object.fromEntries(segs([p])[0].id.split('+').map(id => [id, 'accepted']))
  assert.deepEqual(segs([p], { handled }), [])
  // 앞뒤로 커밋이 더 올라와도 처리한 시간과 겹치지 않는다
  const more = pull(1, [commit('09:50'), ...p.commits, commit('10:22')])
  assert.deepEqual(times(segs([more], { handled })), ['09:30-09:50', '10:10-10:22'])
})

test('이 컴퓨터의 대화 기록에 있는 시간은 다시 내지 않는다', () => {
  const p = [pull(1, [commit('10:30'), commit('11:15'), commit('11:35')], { createdMs: at('11:16') })]
  const projects = [project('10:00', '11:00')]
  // 끝나고 20분 안의 커밋까지 같은 일, 그 뒤는 새 구간
  projects[0].replies = Array.from({ length: 7 }, (_, i) => at('10:00') + i * 10 * 60_000)
  assert.deepEqual(times(segs(p, { projects, repos: ['me/mars'] })), ['11:20-11:35'])
  assert.deepEqual(times(segs(p, { projects })), ['11:20-11:35'], '원격을 모르면 폴더 이름으로')
  assert.deepEqual(times(segs(p, { projects, repos: ['me/other'] })), ['10:10-11:35'], '다른 저장소')
})

test('두 커밋 사이에 대화 기록이 있으면 나눈다', () => {
  const p = [pull(1, [commit('10:00'), commit('10:40')])]
  assert.deepEqual(times(segs(p, { projects: [project('10:05', '10:10')] })), ['09:40-10:00', '10:30-10:40'])
})

test('원격 주소에서 저장소 이름', () => {
  for (const url of ['https://github.com/Me/MARS.git', 'git@github.com:Me/MARS.git', 'ssh://git@github.com/Me/MARS', 'https://x@github.com/Me/MARS/', 'git@github.com-work:Me/MARS.git', 'ssh://git@ssh.github.com:443/Me/MARS.git']) {
    assert.equal(githubRepo(url), 'me/mars', url)
  }
  for (const url of ['https://gitlab.com/me/mars.git', 'https://notgithub.com/me/mars', '/home/me/mars', '']) assert.equal(githubRepo(url), null, url)
})

// ── 읽기 ──

const PR = { number: 7, title: '제목', created_at: '2026-12-24T01:00:00Z', updated_at: 'u1', repository_url: 'https://api.github.com/repos/me/MARS' }
const COMMIT = { sha: 'a', commit: { author: { date: '2026-12-24T01:00:00Z' } }, author: { login: 'claude', type: 'User' }, parents: [{}] }
function fake(pr = PR) {
  const calls = []
  const get = async path => {
    calls.push(path)
    return path === 'user' ? { login: 'me' } : path === 'search/issues' ? { items: [pr] } : [COMMIT]
  }
  return { calls, get }
}

test('꺼져 있으면 GitHub 에 아무것도 묻지 않는다', async () => {
  const { calls, get } = fake()
  const g = createGithub(() => false, get)
  await g.refresh(0, 0)
  assert.deepEqual(calls, [])
  assert.equal(g.status().status, 'off')
})

test('켜면 내 PR 과 커밋을 읽고, 바뀌지 않은 PR 의 커밋은 다시 읽지 않는다', async () => {
  const { calls, get } = fake()
  const g = createGithub(() => true, get)
  await g.refresh(0, 0)
  assert.deepEqual(calls, ['user', 'search/issues', 'repos/me/MARS/pulls/7/commits'])
  assert.deepEqual(g.status(), { status: 'ok', login: 'me', repos: ['me/MARS'] })
  assert.equal(g.pulls()[0].commits[0].login, 'claude')
  await g.refresh(0, 60_000)
  assert.equal(calls.length, 3, '방금 읽었으면 다시 읽지 않는다')
  await g.refresh(0, 0)
  assert.equal(calls.length, 5)
})

test('읽는 도중 끄면 더 묻지 않고, 읽은 것도 남기지 않는다', async () => {
  let on = true
  const calls = []
  const g = createGithub(() => on, async path => {
    calls.push(path)
    on = false
    g.clear()
    return { login: 'me' }
  })
  await g.refresh(0, 0)
  assert.deepEqual(calls, ['user'])
  assert.deepEqual(g.pulls(), [])
  assert.equal(g.status().status, 'off')
})

test('읽지 못하면 던지지 않고 상태에 남긴다', async () => {
  const g = createGithub(() => true, async () => { throw new Error('x') })
  await g.refresh(0, 0)
  assert.equal(g.status().status, 'failed')
})

test('저장소 하나를 못 읽어도 나머지는 읽는다. 모두 못 읽으면 실패다', async () => {
  const other = { ...PR, repository_url: 'https://api.github.com/repos/org/secret' }
  const get = items => async path => {
    if (path === 'user') return { login: 'me' }
    if (path === 'search/issues') return { items }
    if (path.startsWith('repos/org/')) throw new GithubError('failed')
    return [COMMIT]
  }
  const some = createGithub(() => true, get([other, PR]))
  await some.refresh(0, 0)
  assert.deepEqual(some.status(), { status: 'ok', login: 'me', repos: ['me/MARS'] })
  const none = createGithub(() => true, get([other]))
  await none.refresh(0, 0)
  assert.equal(none.status().status, 'failed')
})

test('로그아웃 즉시 이전 로그인, 저장소, PR과 커밋을 폐기한다', async () => {
  const { calls, get } = fake()
  let signed = true
  const changes = []
  const g = createGithub(() => true, async path => {
    if (!signed) throw new GithubError('signed-out')
    return get(path)
  }, s => changes.push(s.status))
  await g.refresh(0, 0)
  signed = false
  await g.refresh(0, 0)
  assert.deepEqual(g.status(), { status: 'signed-out', repos: [] })
  assert.deepEqual(g.pulls(), [])
  signed = true
  await g.refresh(0, 0)
  assert.equal(calls.filter(p => p.includes('/commits')).length, 2)
  assert.deepEqual(changes, ['ok', 'signed-out', 'ok'])
})

test('계정 전환 시 PR 번호와 수정 시각이 같아도 커밋을 다시 읽는다', async () => {
  let login = 'first'
  const g = createGithub(() => true, async path => {
    if (path === 'user') return { login }
    if (path === 'search/issues') {
      if (login === 'second') assert.deepEqual(g.pulls(), [])
      return { items: [{ ...PR, title: login }] }
    }
    return [{ ...COMMIT, sha: login }]
  })
  await g.refresh(0, 0)
  login = 'second'
  await g.refresh(0, 0)
  assert.equal(g.status().login, 'second')
  assert.equal(g.pulls()[0].commits[0].sha, 'second')
})
