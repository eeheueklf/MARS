// 커밋 제목 찾기 시험 — git 이 없는 곳에서는 건너뛴다
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { commitSubject, findGit } from '../src/main/gitSubject.ts'

const git = findGit()
const at = (h, m) => new Date(2026, 11, 9, h, m).getTime()

test('git 은 절대 경로로만 찾는다', () => {
  assert.ok(git === null || isAbsolute(git))
})

test('저장소가 아니거나 없는 폴더, 상대 경로면 null', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mars-nogit-'))
  try {
    assert.equal(await commitSubject(dir, at(10, 0), at(11, 0)), null)
    assert.equal(await commitSubject(join(dir, 'missing'), at(10, 0), at(11, 0)), null)
    assert.equal(await commitSubject('.', at(10, 0), at(11, 0)), null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('그 시간에 만든 커밋 가운데 마지막 것의 제목', { skip: !git }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mars-git-'))
  const run = (args, env = {}) => execFileSync(git, args, { cwd: dir, env: { ...process.env, ...env }, stdio: 'ignore' })
  const commit = (subject, t) => {
    writeFileSync(join(dir, 'f.txt'), subject)
    const date = new Date(t).toISOString()
    run(['add', '.'])
    run(['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', `${subject}\n\n본문`],
      { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date })
  }
  try {
    run(['init', '-q'])
    commit('앞서 한 일', at(9, 0))
    commit('달력 스크롤 고침', at(10, 20))
    commit('테스트 추가', at(10, 40))
    commit('나중에 한 일', at(12, 0))
    assert.equal(await commitSubject(dir, at(10, 0), at(11, 0)), '테스트 추가')
    assert.equal(await commitSubject(dir, at(13, 0), at(14, 0)), null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
