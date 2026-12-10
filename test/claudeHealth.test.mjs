// 대화 기록을 제대로 읽고 있나 판정 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judgeHealth } from '../src/main/claudeHealth.ts'

const base = { rootFound: true, total: 10, stored: 5, files: 3, entries: 40, noId: 0 }

test('정상·처음 사용·최근에 안 씀은 ok', () => {
  assert.equal(judgeHealth(base), 'ok')
  assert.equal(judgeHealth({ ...base, rootFound: false, total: 0, stored: 0, files: 0, entries: 0 }), 'ok')  // Claude Code 를 안 씀
  assert.equal(judgeHealth({ ...base, files: 0, entries: 0 }), 'ok')  // 기간 안에 쓴 기록이 없을 뿐
  assert.equal(judgeHealth({ ...base, noId: 3 }), 'ok')               // id 없는 줄이 조금 섞임
  // 사람 글이 전부 걸러지는 세션이라도 user 줄 자체는 있다
  assert.equal(judgeHealth({ ...base, activity: { replies: 20, userLines: 5 } }), 'ok')
})

test('쌓아 둔 사용량이 있는데 기록 폴더나 .jsonl 이 없으면 missing', () => {
  assert.equal(judgeHealth({ ...base, rootFound: false, total: 0, files: 0, entries: 0 }), 'missing')
  assert.equal(judgeHealth({ ...base, total: 0, files: 0, entries: 0 }), 'missing')
})

test('기록은 있는데 모양이 다르면 unreadable', () => {
  assert.equal(judgeHealth({ ...base, entries: 0 }), 'unreadable')
  assert.equal(judgeHealth({ ...base, entries: 3, noId: 50 }), 'unreadable')
  assert.equal(judgeHealth({ ...base, activity: { replies: 20, userLines: 0 } }), 'unreadable')
})
