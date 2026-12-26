// 로드맵 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { countable, goalOf, goalPatch, linkProject, linkedItems, monthStarts, reachDate, readNumber, setCurrent, share, stepsOf, ticks } from '../src/renderer/src/calendar/roadmap.ts'
import { freeSpot, movedTo, newPiece, placed, turned } from '../src/renderer/src/calendar/board.ts'

const goal = (target, ...log) => ({ id: 'g', text: '사람 모으기', target, log: log.map(([date, value]) => ({ date, value })) })

test('단계는 실제 숫자가 닿아야 열리고 닿은 날이 남는다', () => {
  const g = goal(100, ['2026-10-03', 2], ['2026-11-08', 11], ['2026-12-16', 26], ['2026-12-23', 32])
  assert.deepEqual(stepsOf(g).map(s => [s.at, s.done, s.date]), [[10, true, '2026-11-08'], [25, true, '2026-12-16'], [50, false, undefined], [100, false, undefined]])
  assert.equal(stepsOf(g)[2].part, 0.28)
  // 다시 내려가면 닫힌다. 첫 기록부터 넘어 있던 단계는 날을 모른다
  assert.deepEqual(stepsOf(goal(100, ['2026-10-03', 30], ['2026-11-08', 11])).map(s => [s.done, s.date]), [[true, undefined], [false, undefined], [false, undefined], [false, undefined]])
  // 작은 목표는 겹치는 단계를 뺀다. 줄이는 목표는 처음 숫자에서 내려간다
  assert.deepEqual(stepsOf(goal(5, ['2026-12-01', 2])).map(s => s.at), [1, 3, 5])
  assert.deepEqual(stepsOf(goal(65, ['2026-10-26', 72], ['2026-12-23', 70])).map(s => [s.at, s.done]), [[71, true], [70, true], [69, false], [65, false]])
  assert.deepEqual(stepsOf(goal(undefined)), [])
  assert.equal(stepsOf(goal(10)).length, 4)
})

test('판의 사진은 끌어도 판을 벗어나지 않고, 거의 바로 서면 똑바로 선다', () => {
  const t = { x: 100, y: 50, w: 200, turn: 3 }
  assert.deepEqual(movedTo(t, 10, -90), { x: 110, y: 0 })
  assert.deepEqual(movedTo(t, -900, 0), { x: -168, y: 50 })
  assert.equal(movedTo(t, 900, 0).x, 968)
  assert.deepEqual(turned(t, 100, 1.5, -2), { x: 50, y: 25, w: 300, turn: 0 })
  assert.equal(turned(t, 100, 0.01, 180).w, 48)
  assert.equal(turned(t, 100, 1, 180).turn, -177)
  assert.equal(turned({ ...t, size: 16 }, 100, 2, 0).size, 32)
})

test('판에 자리가 없는 목표는 겹치지 않게 놓이고, 놓인 것은 그대로다', () => {
  const goals = [{ id: 'a', text: '가' }, { id: 'b', text: '나' }, { id: 'c', text: '다' }, { id: 'd', tier: 'direction', text: '방향' }]
  const photo = { id: 'p', x: 20, y: 100, w: 300, turn: 0, z: 1, src: 'data:', ratio: 1 }
  const items = placed(goals, [photo])
  assert.equal(items[0], photo)
  assert.deepEqual(items.slice(1).map(t => t.goal), ['d', 'a', 'b', 'c'])  // 방향 문장이 맨 위
  assert.equal(items[1].y, 20)
  const h = t => t.src ? 300 : t.kind === 'title' ? 64 : 150
  for (const a of items) for (const b of items) {
    if (a !== b) assert.ok(a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + h(b) || b.y >= a.y + h(a), `${a.id} ${b.id}`)
  }
  assert.equal(placed(goals, items), items)
  assert.deepEqual(countable(goals).map(g => g.id), ['a', 'b', 'c'])
})

test('새 조각은 보고 있는 높이부터 빈자리에 놓인다', () => {
  const first = newPiece([], 'x', 'goal', 'a', 500)
  assert.deepEqual([first.x, first.y], [20, 500])
  assert.deepEqual(freeSpot([first], 440, 150, 500), { x: 480, y: 500 })
  assert.ok(freeSpot([first, { ...first, x: 480 }], 440, 150, 500).y >= 670)
  assert.equal(turned(first, 150, 0.1, 0).w, 220)  // 글자를 읽을 수 있을 만큼은 남는다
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
  assert.deepEqual(setCurrent({ id: 'n', text: '' }, 0, '2026-12-26').log, [{ date: '2026-12-26', value: 0 }])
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

const A = { id: 'a', text: '사람 모으기' }
const B = { id: 'b', text: '글 쓰기' }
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
