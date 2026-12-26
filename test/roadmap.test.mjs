// 로드맵 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addGoal, monthStarts, reachDate, readNumber, setCurrent, setDirection, share, spread, ticks } from '../src/renderer/src/calendar/roadmap.ts'

const goal = (target, ...log) => ({ id: 'g', tier: 'now', text: '사람 모으기', target, log: log.map(([date, value]) => ({ date, value })) })

test('목표는 정한 개수까지만 더하고, 지금 목표는 안 쓰는 색을 받는다', () => {
  let goals = ['가', '나', '다', '라'].reduce((all, t, i) => addGoal(all, `${i}`, 'now', t), [])
  assert.deepEqual(goals.map(g => [g.text, g.slot]), [['가', 0], ['나', 1], ['다', 2]])
  goals = addGoal(goals.filter(g => g.text !== '나'), '9', 'now', ' 마 ')
  assert.deepEqual(goals.map(g => [g.text, g.slot]), [['가', 0], ['다', 2], ['마', 1]])
  assert.equal(addGoal(goals, 'x', 'life', '  '), goals)
  assert.equal('slot' in addGoal([], 'x', 'life', '평생')[0], false)
})

test('방향 문장은 하나만 두고, 비우면 지운다', () => {
  const one = setDirection([], 'd', '만드는 사람')
  assert.deepEqual(one, [{ id: 'd', tier: 'direction', text: '만드는 사람' }])
  assert.deepEqual(setDirection(one, 'e', '쓰는 사람'), [{ id: 'd', tier: 'direction', text: '쓰는 사람' }])
  assert.equal(setDirection(one, 'e', '만드는 사람 '), one)
  assert.deepEqual(setDirection(one, 'e', ''), [])
})

test('숫자 읽기', () => {
  assert.equal(readNumber('1,000'), 1000)
  assert.equal(readNumber(' 7.5 '), 7.5)
  assert.equal(readNumber(''), null)
  assert.equal(readNumber('열'), undefined)
  assert.equal(readNumber('1.2.3'), undefined)
})

test('숫자를 고치면 그날의 기록이 남고, 하루에는 하나만 남는다', () => {
  let g = goal(10, ['2026-12-01', 1])
  g = setCurrent(g, 3, '2026-12-26')
  g = setCurrent(g, 4, '2026-12-26')
  assert.deepEqual(g.log, [{ date: '2026-12-01', value: 1 }, { date: '2026-12-26', value: 4 }])
  assert.equal(setCurrent(g, 4, '2026-12-27'), g)
  assert.deepEqual(setCurrent(g, null, '2026-12-27').log, [{ date: '2026-12-01', value: 1 }])
  assert.deepEqual(setCurrent({ id: 'n', tier: 'now', text: '' }, 0, '2026-12-26').log, [{ date: '2026-12-26', value: 0 }])
})

test('온 만큼 — 늘리는 목표, 줄이는 목표, 숫자가 없는 목표', () => {
  assert.equal(share(goal(100, ['2026-12-01', 32])), 0.32)
  assert.equal(share(goal(100, ['2026-12-01', 0])), 0)
  assert.equal(share(goal(65, ['2026-12-01', 72], ['2026-12-20', 70.25])), 0.25)
  assert.equal(share(goal(0, ['2026-12-01', 200], ['2026-12-20', 50])), 0.75)
  assert.equal(share(goal(65, ['2026-12-01', 72], ['2026-12-20', 80])), 0)
  assert.equal(share(goal(undefined, ['2026-12-01', 32])), null)
  assert.equal(share(goal(100)), null)
})

test('최근 네 주의 속도로 닿을 날을 어림한다', () => {
  // 네 주에 14 → 하루 0.5, 남은 50 은 100일
  const g = goal(100, ['2026-10-01', 0], ['2026-11-25', 36], ['2026-12-23', 50])
  assert.equal(reachDate(g, '2026-12-26'), '2027-04-02')
  assert.equal(reachDate(goal(100, ['2026-12-10', 10], ['2026-12-23', 50]), '2026-12-26'), null)  // 기록이 짧다
  assert.equal(reachDate(g, '2027-02-01'), null)                                                  // 오래 고치지 않았다
  assert.equal(reachDate(goal(100, ['2026-11-01', 60], ['2026-12-23', 50]), '2026-12-26'), null)  // 멀어지고 있다
  assert.equal(reachDate(goal(1000, ['2026-11-01', 1], ['2026-12-23', 2]), '2026-12-26'), null)   // 너무 멀다
  assert.equal(reachDate(goal(100, ['2026-11-01', 60], ['2026-12-23', 100]), '2026-12-26'), null) // 이미 닿았다
  assert.ok(reachDate(goal(65, ['2026-11-01', 72], ['2026-12-23', 70]), '2026-12-26'))            // 줄이는 목표
})

test('그래프의 눈금과 이름표', () => {
  assert.deepEqual(ticks(0, 100), [0, 25, 50, 75, 100])
  assert.deepEqual(ticks(0, 5), [0, 2, 4, 6])
  assert.deepEqual(ticks(65, 72), [64, 66, 68, 70, 72])
  assert.equal(ticks(0, 0).length, 2)
  assert.deepEqual(monthStarts('2026-10-03', '2027-01-01'), ['2026-11-01', '2026-12-01', '2027-01-01'])
  assert.ok(monthStarts('2024-01-01', '2026-12-31').length <= 8)
  assert.deepEqual(spread([100, 104, 20], 18, 200), [100, 118, 20])
  assert.deepEqual(spread([195, 198], 18, 200), [182, 200])
})
