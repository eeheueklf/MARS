// 로드맵 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addGoal, goalOf, goalPatch, linkProject, linkedItems, monthStarts, reachDate, readNumber, setCurrent, setDirection, share, ticks } from '../src/renderer/src/calendar/roadmap.ts'

const goal = (target, ...log) => ({ id: 'g', tier: 'now', text: '사람 모으기', target, log: log.map(([date, value]) => ({ date, value })) })

test('목표는 정한 개수까지만 더한다', () => {
  const goals = ['가', '나', '다', '라'].reduce((all, t, i) => addGoal(all, `${i}`, 'now', ` ${t} `), [])
  assert.deepEqual(goals.map(g => g.text), ['가', '나', '다'])
  assert.equal(addGoal(goals, 'x', 'life', '  '), goals)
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

test('그래프의 눈금', () => {
  assert.deepEqual(ticks(0, 100), [0, 25, 50, 75, 100])
  assert.deepEqual(ticks(0, 5), [0, 2, 4, 6])
  assert.deepEqual(ticks(65, 72), [64, 66, 68, 70, 72])
  assert.equal(ticks(0, 0).length, 2)
  assert.deepEqual(monthStarts('2026-10-03', '2027-01-01'), ['2026-11-01', '2026-12-01', '2027-01-01'])
  assert.ok(monthStarts('2024-01-01', '2026-12-31').length <= 8)
})

const A = { id: 'a', tier: 'now', text: '사람 모으기' }
const B = { id: 'b', tier: 'now', text: '글 쓰기' }
const block = { id: 't', text: '고치기', done: true, date: '2026-12-26', start: '10:30', end: '12:00', work: [{ name: '고치기', project: 'mars' }] }

test('일정의 목표 — 직접 고른 것, 프로젝트의 것, 뺀 것', () => {
  const goals = linkProject([A, B], 'mars', 'a')
  assert.equal(goalOf(block, [A, B]), undefined)
  assert.equal(goalOf(block, goals).id, 'a')
  assert.equal(goalOf({ ...block, goal: 'b' }, goals).id, 'b')
  assert.equal(goalOf({ ...block, goal: '지운 목표' }, goals).id, 'a')
  assert.equal(goalOf({ ...block, goal: '' }, goals), undefined)
  // 프로젝트로 이어진 것을 빼면 '뺐다'고 적고, 아니면 그냥 지운다
  assert.deepEqual(goalPatch({ ...block, goal: 'b' }, goals, undefined), { goal: '' })
  assert.deepEqual(goalPatch({ ...block, goal: 'b' }, [A, B], undefined), { goal: undefined })
  assert.deepEqual(goalPatch(block, goals, 'b'), { goal: 'b' })
})

test('한 프로젝트는 한 목표에만 잇는다', () => {
  const first = linkProject([A, B], 'mars', 'a')
  const moved = linkProject(first, 'mars', 'b')
  assert.deepEqual(moved.map(g => g.projects), [undefined, ['mars']])
  assert.deepEqual(linkProject(moved, 'blog', 'b')[1].projects, ['mars', 'blog'])
  assert.deepEqual(linkProject(moved, 'mars', undefined).map(g => g.projects), [undefined, undefined])
})

test('이번 주 일정을 목표마다 모은다', () => {
  const todos = [
    block,
    { id: 'u', text: '인터뷰', done: false, kind: 'event', date: '2026-12-26', start: '11:00', end: '13:00', goal: 'a' },
    { id: 'v', text: '질문', done: false, date: '2026-12-22', goal: 'a' },
    { id: 'w', text: '여행', done: false, kind: 'event', date: '2026-12-18', endDate: '2026-12-20' },
    { id: 'x', text: '지난주', done: false, kind: 'event', date: '2026-12-19', goal: 'a' },
    { id: 'y', text: '하위', done: false, date: '2026-12-22', parentId: 'v' },
    { id: 'z', text: '매일', done: false, repeat: 'daily' },
  ]
  const map = linkedItems(todos, linkProject([A, B], 'mars', 'a'), '2026-12-20', '2026-12-26')
  assert.deepEqual(map.get('a').items.map(t => t.id), ['v', 't', 'u'])
  assert.equal(map.get('a').minutes, 150)  // 겹친 한 시간은 한 번만
  assert.deepEqual(map.get('').items.map(t => t.id), ['w'])
  assert.equal(map.has('b'), false)
})
