// 달력에 놓기 시험 (겹치는 일정 나란히, 날짜별로 나누기, 종일 줄 맞추기, 월 칸) — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutDay } from '../src/renderer/src/calendar/layout.ts'
import { buildDays, chipJoin, monthCells, shiftMonth, withDraft, whenLabel, GAP_ID, DRAFT_ID } from '../src/renderer/src/calendar/model.ts'
import { setWeekStartDay } from '../src/renderer/src/utils/date.ts'

const at = (h, m = 0) => h * 60 + m
const item = (id, start, end) => ({ id, start, end })
const place = items => Object.fromEntries(layoutDay(items).map(p => [p.id, p]))

test('겹치지 않는 일정은 각자 온 폭', () => {
  const p = place([item('a', at(9), at(10)), item('b', at(10), at(11))])
  assert.deepEqual([p.a.col, p.a.cols, p.b.col, p.b.cols], [0, 1, 0, 1])
})

test('겹치면 나란히, 이어서 겹치는 묶음은 같은 열 수를 쓰고 빈 열을 다시 쓴다', () => {
  const p = place([item('a', at(9), at(10)), item('b', at(9, 30), at(10, 30)), item('c', at(10), at(11))])
  assert.deepEqual([p.a.col, p.b.col, p.c.col], [0, 1, 0])  // c 는 a 가 끝난 열로
  assert.deepEqual([p.a.cols, p.b.cols, p.c.cols], [2, 2, 2])
})

test('같은 시각에 시작하면 긴 것이 왼쪽', () => {
  const p = place([item('short', at(9), at(9, 30)), item('long', at(9), at(11))])
  assert.deepEqual([p.long.col, p.short.col], [0, 1])
})

test('아주 짧은 일정 — 뒤가 비면 20분만큼 그리고, 바로 이어지는 일정이 있으면 한 칸(15분)만', () => {
  assert.equal(place([item('a', at(9), at(9, 5))]).a.visualEnd, at(9, 20))
  const p = place([item('a', at(9), at(9, 5)), item('b', at(9, 15), at(10))])
  assert.equal(p.a.visualEnd, at(9, 15))
  assert.deepEqual([p.a.cols, p.b.cols], [1, 1])  // 겹친 것으로 치지 않는다
})

const D1 = '2026-12-07', D2 = '2026-12-08', D3 = '2026-12-09'
const ev = (id, extra = {}) => ({ id, text: id, done: false, kind: 'event', date: D1, ...extra })
const task = (id, extra = {}) => ({ id, text: id, done: false, date: D1, ...extra })
const ids = list => list.map(t => (t.id.startsWith(GAP_ID) ? 'GAP' : t.id))

test('시간이 있으면 시간표에 — 끝이 없으면 1시간, 자정을 넘기면 그날 끝까지', () => {
  const days = buildDays([
    ev('a', { start: '09:00', end: '10:30' }),
    task('block', { start: '13:00' }),
    ev('late', { start: '23:00', end: '01:00' }),
  ], [D1])
  assert.deepEqual(days[D1].timed.map(t => [t.id, t.start, t.end]),
    [['a', at(9), at(10, 30)], ['block', at(13), at(14)], ['late', at(23), at(24)]])
  assert.deepEqual(days[D1].allDay, [])
})

test('종일 칸 — 일정이 먼저, 그다음 할 일. 매일 반복·하위 할 일·보이는 범위 밖은 그리지 않는다', () => {
  const days = buildDays([
    task('t'),
    ev('e'),
    task('child', { parentId: 't' }),
    { id: 'daily', text: 'daily', done: false, repeat: 'daily', date: D1 },
    ev('other', { date: '2026-12-20' }),
    { id: 'nodate', text: 'x', done: false },
  ], [D1, D2])
  assert.deepEqual(ids(days[D1].allDay), ['e', 't'])
  assert.deepEqual(days[D2].allDay, [])
})

test('여러 날 일정은 날마다 놓이고, 보이는 범위 밖에서 시작해도 걸친 날에는 나온다', () => {
  const days = buildDays([ev('trip', { date: '2026-12-05', endDate: D2 })], [D1, D2, D3])
  assert.deepEqual([D1, D2, D3].map(d => ids(days[d].allDay)), [['trip'], ['trip'], []])
})

test('여러 날 일정은 날마다 같은 높이 — 위가 비면 하루짜리 일정으로 메우고, 없으면 빈 자리', () => {
  const days = buildDays([
    ev('x', { date: D1, endDate: D2 }),   // 0번 줄
    ev('y', { date: D2, endDate: D3 }),   // D2 에서 x 와 겹쳐 1번 줄
    ev('single', { date: D3 }),
    ev('single2', { date: D3 }),
  ], [D1, D2, D3])
  assert.deepEqual(ids(days[D1].allDay), ['x'])
  assert.deepEqual(ids(days[D2].allDay), ['x', 'y'])
  assert.deepEqual(ids(days[D3].allDay), ['single', 'y', 'single2'])  // y 는 1번 줄 그대로

  const gap = buildDays([ev('x', { date: D1, endDate: D2 }), ev('y', { date: D2, endDate: D3 })], [D1, D2, D3])
  assert.deepEqual(ids(gap[D3].allDay), ['GAP', 'y'])
})

test('여러 날 일정의 칩 — 앞뒤 날과 이어 그리되 줄의 처음·끝에서는 끊는다', () => {
  const trip = ev('trip', { date: D1, endDate: D3 })
  assert.deepEqual(chipJoin(trip, D2, false, false), { prev: true, next: true })
  assert.deepEqual(chipJoin(trip, D1, false, false), { prev: false, next: true })
  assert.deepEqual(chipJoin(trip, D3, false, false), { prev: true, next: false })
  assert.deepEqual(chipJoin(trip, D2, true, true), { prev: false, next: false })
  assert.deepEqual(chipJoin(ev('one'), D1, false, false), { prev: false, next: false })
})

test('새 일정 입력 중인 임시 항목', () => {
  const list = withDraft([], { date: D1, start: at(9), end: at(10) })
  assert.deepEqual(list, [{ id: DRAFT_ID, text: '', done: false, kind: 'event', date: D1, start: '09:00', end: '10:00' }])
  assert.equal(withDraft(list, null), list)
})

test('월 보기 칸 — 한 주 시작 요일부터 꽉 찬 주로', () => {
  setWeekStartDay(0)  // 일요일
  let cells = monthCells('2026-12-10')  // 12월 1일은 화요일
  assert.deepEqual([cells.length, cells[0], cells.at(-1)], [35, '2026-11-29', '2027-01-02'])
  setWeekStartDay(1)  // 월요일
  cells = monthCells('2026-12-10')
  assert.deepEqual([cells.length, cells[0], cells.at(-1)], [35, '2026-11-30', '2027-01-03'])
  setWeekStartDay(0)
})

test('달 넘기기 — 그 달 1일로', () => {
  assert.equal(shiftMonth('2026-12-31', 1), '2027-01-01')
  assert.equal(shiftMonth('2026-01-15', -1), '2025-12-01')
})

test('막대에 적는 날짜·시간', () => {
  const t = extra => ({ id: 'a', text: 'x', done: false, date: '2026-12-11', ...extra })
  assert.equal(whenLabel(t({ start: '14:00', end: '15:30' })), '12/11 14:00–15:30')
  assert.equal(whenLabel(t({ start: '09:05' })), '12/11 9:05–10:05')
  assert.equal(whenLabel(t({})), '12/11')
  assert.equal(whenLabel(t({ kind: 'event', endDate: '2027-01-02' })), '12/11–1/2')
})
