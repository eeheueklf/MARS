// 일정 시작 전 알림 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dueReminders } from '../src/main/reminders.ts'

const D = '2026-12-24'
const at = (time, day = D) => new Date(`${day}T${time}`).getTime()
const ev = (id, extra) => ({ id, text: id, kind: 'event', done: false, date: D, start: '10:00', end: '11:00', ...extra })
const due = (todos, last, now, before = 10) => dueReminders(todos, before, at(last), at(now), D).map(r => r.id)

test('시작 10분 전이 지나는 순간 한 번만 알린다', () => {
  assert.deepEqual(due([ev('a')], '09:49:30', '09:50:00'), ['a'])
  assert.deepEqual(due([ev('a')], '09:50:00', '09:50:30'), [])
  assert.deepEqual(due([ev('a')], '09:49:00', '09:49:30'), [])
  assert.deepEqual(dueReminders([ev('a')], 10, at('09:49:30'), at('09:50:10'), D)[0], { id: 'a', title: 'a', start: '10:00', end: '11:00', minutesLeft: 10 })
})

test('자다 깨어 늦었으면 남은 시간을 적고, 이미 시작했으면 알리지 않는다', () => {
  assert.equal(dueReminders([ev('a')], 10, at('08:00:00'), at('09:56:30'), D)[0].minutesLeft, 4)
  assert.deepEqual(due([ev('a')], '08:00:00', '10:00:00'), [])
})

test('종일 일정·할 일 블록은 빼고, 꺼 두면 아무것도 알리지 않는다', () => {
  assert.deepEqual(due([ev('a', { start: undefined }), ev('b', { kind: 'task' })], '09:49:30', '09:50:00'), [])
  assert.deepEqual(due([ev('a')], '09:49:30', '09:50:00', 0), [])
})

test('반복 일정은 오늘 회차로, 자정 바로 뒤의 일정도 알린다', () => {
  assert.deepEqual(due([ev('w', { date: '2026-12-10', every: 'week' })], '09:49:30', '09:50:00'), ['w@2026-12-24'])
  assert.deepEqual(due([ev('n', { date: '2026-12-25', start: '00:05', end: '00:30' })], '23:54:30', '23:55:00'), ['n'])
})

test('손상된 항목과 반복 날짜를 제외하고 정상 일정은 알린다', () => {
  assert.deepEqual(due([null, 42, {}, ev('bad', { every: 'day', date: 'x' }), ev('good')], '09:49', '09:50'), ['good'])
})
