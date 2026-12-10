// 제안과 같은 일인 할 일 찾기 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchTodo } from '../src/renderer/src/types/activity.ts'

const proposal = { id: 'p', date: '2026-12-09', start: '14:00', end: '16:00', name: '플래너 색 설정 추가', project: 'mars' }
const todo = (id, text, extra = {}) => ({ id, text, done: false, date: '2026-12-09', ...extra })
const match = todos => matchTodo(proposal, todos)?.id

test('시간이 없는 할 일은 이름이 겹치면 — 띄어쓰기·조사·대소문자는 무시', () => {
  assert.equal(match([todo('a', '장보기'), todo('b', '색 설정')]), 'b')
  assert.equal(match([todo('a', '플래너에 색설정 넣기')]), 'a')
  assert.equal(match([todo('a', 'MARS 릴리즈')]), 'a')          // 프로젝트 이름
  assert.equal(match([todo('a', '영어 공부 설정')]), undefined)  // 한 쌍만 겹치면 우연
  assert.equal(match([todo('a', '설정')]), undefined)
  assert.equal(match([]), undefined)
})

test('시간을 잡아 둔 할 일은 제안의 절반 넘게 겹치면 — 이름만 맞는 것보다 먼저', () => {
  assert.equal(match([todo('a', '회의 준비', { start: '14:30', end: '16:30' })]), 'a')
  assert.equal(match([todo('a', '회의 준비', { start: '15:30', end: '17:00' })]), undefined)  // 30분만 겹침
  assert.equal(match([todo('n', '색 설정'), todo('t', '코딩', { start: '14:00', end: '16:00' })]), 't')
  // 더 많이 겹치는 쪽
  assert.equal(match([todo('a', 'x', { start: '13:00', end: '15:10' }), todo('b', 'y', { start: '14:00', end: '15:50' })]), 'b')
  // 시간이 안 맞는 블록은 이름이 같아도 아니다 (다른 때 하기로 한 일)
  assert.equal(match([todo('a', '색 설정', { start: '09:00', end: '10:00' })]), undefined)
})

test('다른 날, 끝낸 것, 일정, 매일 반복, 건너뛴 것, 하위 할 일을 가진 것은 보지 않는다', () => {
  assert.equal(match([todo('a', '색 설정', { date: '2026-12-08' })]), undefined)
  assert.equal(match([todo('a', '색 설정', { done: true })]), undefined)
  assert.equal(match([todo('a', '색 설정', { kind: 'event' })]), undefined)
  assert.equal(match([{ id: 'a', text: '색 설정', done: false, repeat: 'daily' }]), undefined)
  assert.equal(match([todo('a', '색 설정', { skipped: true })]), undefined)
  // 하위 할 일은 그 자체로 맞춘다
  assert.equal(match([todo('a', '색 설정'), todo('c', '색 설정 화면', { parentId: 'a' })]), 'c')
})
