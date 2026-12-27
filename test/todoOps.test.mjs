// 할 일 목록 고르기·바꾸기 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as ops from '../src/renderer/src/hooks/todoOps.ts'
import { putBack } from '../src/renderer/src/utils/restore.ts'

const TODAY = '2026-12-10'
const TOMORROW = '2026-12-11'
const todo = (id, extra = {}) => ({ id, text: id, done: false, date: TODAY, ...extra })
const ids = list => list.map(t => t.id)

test('오늘 목록 — 매일 반복이 먼저, 시간을 잡은 할 일과 일정은 빼고', () => {
  const all = [
    todo('a'),
    todo('timed', { start: '09:00', end: '10:00' }),
    todo('event', { kind: 'event' }),
    todo('later', { date: TOMORROW }),
    { id: 'daily', text: 'daily', done: false, repeat: 'daily', completedDates: [TODAY] },
    { id: 'daily2', text: 'daily2', done: false, repeat: 'daily', completedDates: ['2026-12-09'] },
  ]
  const today = ops.todayTodos(all, TODAY)
  assert.deepEqual(ids(today), ['daily', 'daily2', 'a'])
  assert.deepEqual(today.map(t => t.done), [true, false, false])  // 매일 반복은 오늘 했는지
})

test('예정 — 오늘 뒤의 안 끝낸 할 일, 다가오는 종일 일정은 가까운 날부터', () => {
  const all = [
    todo('a'),
    todo('later', { date: TOMORROW }),
    todo('later-done', { date: TOMORROW, done: true }),
    todo('ev-far', { kind: 'event', date: '2026-12-20' }),
    todo('ev-near', { kind: 'event', date: TOMORROW }),
    todo('ev-timed', { kind: 'event', date: TOMORROW, start: '09:00' }),
  ]
  assert.deepEqual(ids(ops.scheduledTodos(all, TODAY)), ['later'])
  assert.deepEqual(ids(ops.upcomingEvents(all, TODAY)), ['ev-near', 'ev-far'])
})

test('추가 — 오늘 날짜로, 매일 반복은 날짜 없이, 하위 할 일은 부모 날짜로', () => {
  assert.deepEqual(ops.addTodo([], 'n', '새 일', TODAY), [{ id: 'n', text: '새 일', done: false, date: TODAY }])
  const rule = ops.makeRepeat('day', TODAY)
  assert.deepEqual(ops.addTodo([], 'n', '매일', TODAY, { repeat: rule }),
    [{ id: 'n', text: '매일', done: false, repeat: { every: 'day', from: TODAY }, completedDates: [] }])
  const parent = todo('p', { date: TOMORROW })
  assert.deepEqual(ops.addTodo([parent], 'c', '하위', TODAY, { parentId: 'p' })[1],
    { id: 'c', text: '하위', done: false, parentId: 'p', date: TOMORROW })
})

test('체크 — 매일 반복은 오늘 날짜만 넣고 뺀다', () => {
  assert.equal(ops.toggleTodo([todo('a')], 'a', TODAY)[0].done, true)
  const daily = { id: 'd', text: 'd', done: false, repeat: 'daily', completedDates: ['2026-12-09'] }
  const on = ops.toggleTodo([daily], 'd', TODAY)
  assert.deepEqual(on[0].completedDates, ['2026-12-09', TODAY])
  assert.equal(on[0].done, false)
  assert.deepEqual(ops.toggleTodo(on, 'd', TODAY)[0].completedDates, ['2026-12-09'])
})

// TODAY(2026-12-10)는 목요일
const repeating = (id, repeat, completedDates = []) => ({ id, text: id, done: false, repeat, completedDates })

test('할 일의 반복 만들기 — 고른 요일 가운데 가장 가까운 날부터', () => {
  assert.deepEqual(ops.makeRepeat('week', TODAY), { every: 'week', from: TODAY })
  assert.deepEqual(ops.makeRepeat('week', TODAY, { days: [6, 4] }), { every: 'week', from: TODAY, days: [4, 6] })
  assert.deepEqual(ops.makeRepeat('week', TODAY, { days: [2] }), { every: 'week', from: '2026-12-15' })
  assert.deepEqual(ops.weekdaysOf(ops.makeRepeat('week', TODAY, { days: [2] })), [2])
  assert.deepEqual(ops.makeRepeat('month', '2026-12-25', { until: '2027-03-01' }), { every: 'month', from: '2026-12-25', until: '2027-03-01' })
  assert.deepEqual(ops.makeRepeat('month', '2026-12-25', { until: '2026-12-20' }), { every: 'month', from: '2026-12-25', until: '2026-12-25' })
})

test('반복 할 일은 할 날에만 오늘 목록에 나오고, 못 한 날은 쌓이지 않는다', () => {
  const all = [
    repeating('thu', ops.makeRepeat('week', '2026-12-01', { days: [2, 4] }), ['2026-12-08']),
    repeating('fri', ops.makeRepeat('week', '2026-12-01', { days: [5] })),
    repeating('over', { every: 'day', from: '2026-12-01', until: '2026-12-09' }),
    repeating('deleted', { every: 'day', from: '2026-12-01', ended: true }, ['2026-12-09']),
    repeating('later', { every: 'day', from: TOMORROW }),
  ]
  assert.deepEqual(ids(ops.todayTodos(all, TODAY)), ['thu'])
  assert.deepEqual(ops.overdueTodos(all, TODAY, '2026-12-01'), [])
  assert.deepEqual(ops.scheduledTodos(all, TODAY), [])
  assert.deepEqual(all.map(t => ops.nextRepeatDay(t.repeat, TODAY)), [TODAY, TOMORROW, undefined, undefined, TOMORROW])
})

test('달력의 반복 할 일 — 한 날과 오늘만. 예전의 매일 반복도 같다', () => {
  const all = [
    repeating('a', ops.makeRepeat('week', '2026-12-01', { days: [2, 4] }), ['2026-12-03']),
    repeating('old', 'daily', ['2026-12-09', TODAY]),
    repeating('deleted', { every: 'day', from: '2026-12-01', ended: true }, ['2026-12-08']),
    todo('plain'),
  ]
  assert.deepEqual(ops.repeatDays(all, TODAY), [
    { id: 'a@2026-12-03', text: 'a', done: true, date: '2026-12-03' },
    { id: `a@${TODAY}`, text: 'a', done: false, date: TODAY },
    { id: 'old@2026-12-09', text: 'old', done: true, date: '2026-12-09' },
    { id: `old@${TODAY}`, text: 'old', done: true, date: TODAY },
    { id: 'deleted@2026-12-08', text: 'deleted', done: true, date: '2026-12-08' },
  ])
  const off = ops.patchRepeatDay(all, 'a', '2026-12-03', { done: false })
  assert.deepEqual(off[0].completedDates, [])
  assert.equal(ops.patchRepeatDay(all, 'a', TODAY, { text: '새 이름' })[0].text, '새 이름')
  assert.equal(ops.patchRepeatDay(all, 'a', '2026-12-03', { done: true, text: 'a' }), all)
  assert.equal(ops.patchRepeatDay(all, 'a', TODAY, { date: TOMORROW }), all)
})

test('반복 관리의 목록 — 다음 차례가 가까운 것부터, 지운 것과 지난 일정은 뺀다', () => {
  const event = (id, date, extra) => ({ id, text: id, done: false, kind: 'event', date, every: 'week', ...extra })
  const list = ops.repeatList([
    repeating('over', { every: 'day', from: '2026-12-01', until: '2026-12-09' }),
    repeating('fri', { every: 'week', from: '2026-12-04' }),
    repeating('old', 'daily'),
    repeating('deleted', { every: 'day', from: '2026-12-01', ended: true }, ['2026-12-09']),
    event('sat', '2026-12-05'),
    event('thu', '2026-12-03'),
    event('past', '2026-12-03', { until: '2026-12-08' }),
    event('once', TODAY, { every: undefined }),
    todo('plain'),
  ], TODAY)
  assert.deepEqual(list.todos.map(t => [t.todo.id, t.next]), [['old', TODAY], ['fri', TOMORROW], ['over', undefined]])
  assert.deepEqual(list.events.map(t => [t.id, t.date]), [[`thu@${TODAY}`, TODAY], ['sat@2026-12-12', '2026-12-12']])
})

test('반복 할 일을 지우면 한 날의 기록은 남는다', () => {
  const all = [repeating('a', { every: 'day', from: '2026-12-01' }, ['2026-12-09']), repeating('old', 'daily', ['2026-12-08']), repeating('never', 'daily')]
  const gone = ['a', 'old', 'never'].reduce((list, id) => ops.endRepeat(list, id), all)
  assert.deepEqual(ids(gone), ['a', 'old'])
  assert.deepEqual(ops.todayTodos(gone, TODAY), [])
  assert.deepEqual(ids(ops.repeatDays(gone, TODAY)), ['a@2026-12-09', 'old@2026-12-08'])
  // 남은 날의 체크를 모두 풀면 없어진다. 지우지 않은 것은 남는다
  assert.deepEqual(ids(ops.toggleTodo(gone, 'a', '2026-12-09')), ['old'])
  assert.deepEqual(ids(ops.toggleTodo(all, 'a', '2026-12-09')), ['a', 'old', 'never'])
})

test('지우면 하위 할 일도 같이', () => {
  const all = [todo('a'), todo('a1', { parentId: 'a' }), todo('b'), todo('b1', { parentId: 'b' })]
  assert.deepEqual(ids(ops.removeTodo(all, 'a')), ['b', 'b1'])
  assert.deepEqual(ids(ops.removeTodo(all, 'a1')), ['a', 'b', 'b1'])
})

test('고치기 — undefined 로 준 필드는 지우고, 할 일의 날짜를 옮기면 하위 할 일도 따라간다', () => {
  const all = [todo('a', { start: '09:00', end: '10:00', color: '#fff' }), todo('a1', { parentId: 'a' }), todo('b')]
  const next = ops.patchTodoIn(all, 'a', { date: TOMORROW, start: undefined, end: undefined })
  assert.deepEqual(next[0], { id: 'a', text: 'a', done: false, date: TOMORROW, color: '#fff' })
  assert.equal(next[1].date, TOMORROW)
  assert.equal(next[2], all[2])  // 다른 것은 그대로
  // 일정은 하위 할 일을 끌고 가지 않는다
  const ev = [todo('e', { kind: 'event' }), todo('x', { parentId: 'e' })]
  assert.equal(ops.patchTodoIn(ev, 'e', { date: TOMORROW })[1].date, TODAY)
})

test('다른 날로 옮기기 — 하위 할 일과 함께', () => {
  const next = ops.moveToDate([todo('a'), todo('a1', { parentId: 'a' }), todo('b')], 'a', TOMORROW)
  assert.deepEqual(next.map(t => t.date), [TOMORROW, TOMORROW, TODAY])
})

test('순서 바꾸기 — 부모는 하위 할 일과 한 덩어리로, 뒤에 놓으면 놓는 곳의 하위 할 일 다음에', () => {
  const all = [todo('a'), todo('a1', { parentId: 'a' }), todo('b'), todo('b1', { parentId: 'b' }), todo('c')]
  assert.deepEqual(ids(ops.moveTodo(all, 'a', 'b', 'after')), ['b', 'b1', 'a', 'a1', 'c'])
  assert.deepEqual(ids(ops.moveTodo(all, 'c', 'a', 'before')), ['c', 'a', 'a1', 'b', 'b1'])
  assert.deepEqual(ids(ops.moveTodo(all, 'c', 'a', 'after')), ['a', 'a1', 'c', 'b', 'b1'])
})

test('순서 바꾸기 — 다른 날의 할 일 옆에 놓으면 그 날짜가 된다 (하위 할 일도)', () => {
  const all = [todo('a'), todo('later', { date: TOMORROW }), todo('later1', { date: TOMORROW, parentId: 'later' })]
  const next = ops.moveTodo(all, 'later', 'a', 'before')
  assert.deepEqual(ids(next), ['later', 'later1', 'a'])
  assert.deepEqual(next.map(t => t.date), [TODAY, TODAY, TODAY])
})

test('순서 바꾸기 — 하위 할 일은 같은 부모 안에서만, 옮길 수 없으면 목록 그대로', () => {
  const all = [
    todo('a'), todo('a1', { parentId: 'a' }), todo('a2', { parentId: 'a' }), todo('b'), todo('b1', { parentId: 'b' }),
    { id: 'daily', text: 'daily', done: false, repeat: 'daily' },
  ]
  assert.deepEqual(ids(ops.moveTodo(all, 'a2', 'a1', 'before')), ['a', 'a2', 'a1', 'b', 'b1', 'daily'])
  assert.equal(ops.moveTodo(all, 'a1', 'b1', 'before'), all)    // 다른 부모의 하위 할 일
  assert.equal(ops.moveTodo(all, 'a1', 'b', 'before'), all)     // 하위 할 일을 부모 자리로
  assert.equal(ops.moveTodo(all, 'b', 'a1', 'before'), all)     // 부모를 하위 할 일 자리로
  assert.equal(ops.moveTodo(all, 'a', 'daily', 'after'), all)   // 매일 반복과는 섞지 않는다
  assert.equal(ops.moveTodo(all, 'a', 'a', 'after'), all)
  assert.equal(ops.moveTodo(all, 'a', 'none', 'after'), all)
})

test('제안을 확정한 블록의 작업 목록은 고치고 옮겨도 남는다', () => {
  const work = [{ name: '막대 정리', project: 'mars' }, { name: '글 초안', project: 'blog' }]
  const block = { id: 'w', text: '막대 정리', done: true, date: '2026-12-09', start: '10:00', end: '11:00', work }
  const edited = ops.patchTodoIn([block], 'w', { text: '새 이름', start: '10:30', color: undefined })
  assert.deepEqual(ops.moveToDate(edited, 'w', '2026-12-10')[0].work, work)
})

test('지운 것 되돌리기 — 하위 할 일까지 원래 자리로', () => {
  const all = [todo('a'), todo('p'), todo('b'), todo('c', { parentId: 'p' }), todo('d')]
  const removed = ops.removedWith(all, 'p')
  const left = ops.removeTodo(all, 'p')
  assert.deepEqual(ids(left), ['a', 'b', 'd'])
  assert.deepEqual(putBack(left, removed), all)
  // 맨 앞에 있던 것
  assert.deepEqual(putBack(ops.removeTodo(all, 'a'), ops.removedWith(all, 'a')), all)
  // 이미 있으면 두 번 넣지 않는다
  assert.deepEqual(putBack(all, removed), all)
})

test('지운 것 되돌리기 — 그 사이 목록이 바뀌었어도', () => {
  const all = [todo('a'), todo('b'), todo('c')]
  const removed = ops.removedWith(all, 'b')
  // 순서가 바뀌면 앞에 있던 항목 뒤로
  assert.deepEqual(ids(putBack([todo('c'), todo('a'), todo('new')], removed)), ['c', 'a', 'b', 'new'])
  // 앞에 있던 항목이 없어졌으면 원래 순번에
  assert.deepEqual(ids(putBack([todo('c'), todo('new')], removed)), ['c', 'b', 'new'])
})

test('못 끝낸 지난 할 일 — 정한 날부터 어제까지, 시간 없는 부모만 가까운 날부터', async () => {
  const { overdueTodos } = await import('../src/renderer/src/hooks/todoOps.ts')
  const t = (id, date, more) => ({ id, text: id, done: false, date, ...more })
  const all = [
    t('그제', '2026-12-22'), t('어제', '2026-12-23'), t('오늘', '2026-12-24'), t('오래전', '2026-12-10'),
    t('끝냄', '2026-12-23', { done: true }), t('일정', '2026-12-23', { kind: 'event' }),
    t('시간', '2026-12-23', { start: '10:00', end: '11:00' }), t('하위', '2026-12-23', { parentId: '어제' }),
  ]
  assert.deepEqual(overdueTodos(all, '2026-12-24', '2026-12-17').map(x => x.id), ['어제', '그제'])
})

test('바꾼 것 무르기 — 바뀐 칸만 되돌리고, 그 사이 고친 것은 남긴다', async () => {
  const { revert } = await import('../src/renderer/src/utils/restore.ts')
  const a = { id: 'a', text: '회의', date: '2026-12-24' }
  const b = { id: 'b', text: '그대로' }
  const moved = { ...a, date: '2026-12-25', start: '10:00' }
  const undo = revert([a, b], [moved, b])
  assert.deepEqual(undo([{ ...moved, text: '새 이름' }, b, { id: 'c' }]), [{ ...a, text: '새 이름' }, b, { id: 'c' }])
  // 새로 생긴 것은 없애고, 없어진 것은 제자리에
  assert.deepEqual(revert([a, b], [b, { id: 'n' }])([b, { id: 'n' }]), [a, b])
  assert.equal(revert([a, b], [{ ...a }, b]), null)
})

test('복제 — 반복과 작업 기록은 떼고, 하위 할 일과 함께 안 끝낸 것으로', () => {
  let n = 0
  const newId = () => `n${++n}`
  const occ = { id: 'w@2026-12-10', text: '회의', kind: 'event', done: false, date: TODAY, start: '10:00', end: '11:00', every: 'week', days: [2, 4], until: '2027-01-01', skip: [] }
  assert.deepEqual(ops.copyTodo([], occ, { date: TOMORROW }, newId), [{ id: 'n1', text: '회의', kind: 'event', done: false, date: TOMORROW, start: '10:00', end: '11:00' }])
  const block = todo('b', { done: true, start: '09:00', end: '10:00', work: [{ name: 'x', project: 'mars' }] })
  const child = todo('c', { parentId: 'b', done: true })
  assert.deepEqual(ops.copyTodo([block, child], block, { date: TOMORROW, start: '14:00', end: '15:00' }, newId), [
    { id: 'n2', text: 'b', done: false, date: TOMORROW, start: '14:00', end: '15:00' },
    { id: 'n3', text: 'c', done: false, date: TOMORROW, parentId: 'n2' },
  ])
  assert.deepEqual(ops.copyTodo([], undefined, {}, newId), [])
})

test('다가오는 일정 — 매일·평일마다 되풀이하는 것은 가장 가까운 하나만', () => {
  const day = (d, every) => ({ id: `${every}@${d}`, text: every, kind: 'event', done: false, date: d, every })
  const all = [day('2026-12-11', 'day'), day('2026-12-12', 'day'), day('2026-12-11', 'week'), day('2026-12-18', 'week')]
  const many = ['2026-12-12', '2026-12-15'].map(d => ({ ...day(d, 'week'), id: `many@${d}`, days: [2, 6] }))
  assert.deepEqual(ids(ops.upcomingEvents(many, TODAY)), ['many@2026-12-12'])
  assert.deepEqual(ids(ops.upcomingEvents(all, TODAY)), ['day@2026-12-11', 'week@2026-12-11', 'week@2026-12-18'])
})

test('목표에 이은 할 일 — 목표와 한 번에 오르는 숫자를 적고, 잇지 않으면 적지 않는다', () => {
  assert.deepEqual(ops.addTodo([], 'a', '글', TODAY, { goal: 'g', amount: 3 }), [{ id: 'a', text: '글', done: false, goal: 'g', amount: 3, date: TODAY }])
  assert.deepEqual(ops.addTodo([], 'a', '글', TODAY, { amount: 3 }), [{ id: 'a', text: '글', done: false, date: TODAY }])
})
