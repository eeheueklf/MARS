// 달력에 놓기 시험 (겹치는 일정 나란히, 날짜별로 나누기, 종일 줄 맞추기, 월 칸) — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutDay } from '../src/renderer/src/calendar/layout.ts'
import { buildDays, chipJoin, coveredMinutes, isWorkBlock, dayItems, ddays, editItems, endTime, mergeWorks, monthCells, moveStart, readTime, repeatDetail, resizeEnd, resizeStart, startPatch, shiftMonth, showsIn, stepTime, twoDayStart, timeRange, timeSpan, withEnd, withDraft, GAP_ID, DRAFT_ID } from '../src/renderer/src/calendar/model.ts'
import { setWeekStartDay } from '../src/renderer/src/utils/date.ts'

const at = (h, m = 0) => h * 60 + m
const item = (id, start, end) => ({ id, start, end })
const place = items => Object.fromEntries(layoutDay(items).map(p => [p.id, p]))

test('언제 반복하는지 한 줄로', () => {
  const wed = '2026-12-30'
  assert.equal(repeatDetail('day', wed), '매일')
  assert.equal(repeatDetail('week', wed), '매주 수')
  assert.equal(repeatDetail('week', wed, [0, 3]), '매주 수·일')
  assert.equal(repeatDetail('biweek', wed), '2주마다 수')
  assert.equal(repeatDetail('month', wed), '매월 30일')
  assert.equal(repeatDetail('year', wed, undefined, '2028-01-01'), '매년 12월 30일 · 1월 1일 (토)까지')
})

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

test('시간이 있으면 시간표에 — 끝이 없으면 1시간, 자정을 넘기면 그날 끝까지와 다음 날 0시부터로 나눈다', () => {
  const days = buildDays([
    ev('a', { start: '09:00', end: '10:30' }),
    task('block', { start: '13:00' }),
    ev('late', { start: '23:00', end: '01:00' }),
    ev('midnight', { start: '22:00', end: '24:00' }),
    task('noend', { start: '23:30' }),
  ], [D1, D2])
  assert.deepEqual(days[D1].timed.map(t => [t.id, t.start, t.end]),
    [['a', at(9), at(10, 30)], ['block', at(13), at(14)], ['midnight', at(22), at(24)], ['late', at(23), at(24)], ['noend', at(23, 30), at(24)]])
  assert.deepEqual(days[D1].allDay, [])
  // 다음 날에는 넘어온 조각만 — 일정 전체 범위(from·to)는 두 조각이 같다
  const late = days[D1].timed.find(t => t.id === 'late')
  assert.deepEqual([late.more, late.tail, late.from, late.to], [true, undefined, at(23), at(25)])
  assert.deepEqual(days[D2].timed.map(t => [t.id, t.start, t.end, t.tail, t.from, t.to]), [['late', 0, at(1), true, at(23), at(25)]])
})

test('자정을 넘기는 일정 — 앞날이 보이는 범위 밖이어도 넘어온 조각은 그리고, 하루 목록에는 시작한 날에만', () => {
  const todos = [ev('late', { start: '23:00', end: '01:00' })]
  assert.deepEqual(buildDays(todos, [D2])[D2].timed.map(t => [t.id, t.start, t.end]), [['late', 0, at(1)]])
  assert.deepEqual(dayItems(todos, D1).map(i => [i.todo.id, i.time]), [['late', '23:00']])
  assert.deepEqual(dayItems(todos, D2), [])
})

test('자정을 넘기는 일정 — 앞날·뒷날 어느 쪽에서 겹치든 두 조각이 같은 열·같은 폭, 어느 날만 그려도 같다', () => {
  const todos = [
    ev('late', { start: '23:00', end: '02:00' }),
    ev('eve', { start: '22:00', end: '23:30' }),                 // 앞날에서만 겹친다
    ev('dawn', { date: D2, start: '01:00', end: '03:00' }),      // 뒷날에서만 겹친다
    ev('noon', { date: D2, start: '12:00', end: '13:00' }),      // 겹치지 않는다
  ]
  const pos = (days, d) => Object.fromEntries(buildDays(todos, days)[d].timed.map(t => [t.id, [t.col, t.cols]]))
  const both = [D1, D2]
  assert.deepEqual(pos(both, D1), { eve: [0, 2], late: [1, 2] })
  assert.deepEqual(pos(both, D2), { late: [1, 2], dawn: [0, 2], noon: [0, 1] })
  assert.deepEqual(pos([D1], D1), pos(both, D1))
  assert.deepEqual(pos([D2], D2), pos(both, D2))
})

test('매일 밤 자정을 넘기는 기록 — 낮에 끊기면 날마다 따로 놓고, 낮을 통째로 건너 이어지면 같이 놓는다', () => {
  const D0 = '2026-12-06'
  const sleep = d => ev('sleep' + d, { date: d, start: '23:00', end: '07:00' })
  const todos = [sleep(D0), sleep(D1), sleep(D2), ev('eve', { date: D0, start: '22:30', end: '23:30' }), ev('lunch', { date: D2, start: '12:00', end: '13:00' })]
  const pos = (list, d) => Object.fromEntries(buildDays(list, [d])[d].timed.map(t => [t.id + (t.tail ? '~' : ''), [t.col, t.cols]]))
  // D0 저녁의 겹침은 D1 아침 조각까지만 — D1 밤·D2 는 혼자
  assert.deepEqual(pos(todos, D1), { ['sleep' + D0 + '~']: [1, 2], ['sleep' + D1]: [0, 1] })
  assert.deepEqual(pos(todos, D2), { ['sleep' + D1 + '~']: [0, 1], lunch: [0, 1], ['sleep' + D2]: [0, 1] })
  // D1 을 아침부터 밤까지 덮는 일정이 있으면 D0 저녁의 겹침이 D2 아침 조각까지 이어진다
  const allDay = [...todos, ev('long', { start: '06:00', end: '23:30' })]
  assert.equal(pos(allDay, D2)['sleep' + D1 + '~'][1], pos(allDay, D0)['sleep' + D0][1])
  assert.ok(pos(allDay, D2)['sleep' + D1 + '~'][1] > 1)
})

test('시간 범위 — 끝이 시작보다 이르면 다음 날, 저장할 때는 다시 그날 시각으로', () => {
  assert.deepEqual(timeSpan({ start: '23:00', end: '01:00' }), { start: at(23), end: at(25) })
  assert.deepEqual(timeSpan({ start: '09:00', end: '09:00' }), { start: at(9), end: at(24) })
  assert.deepEqual([endTime(at(25)), endTime(at(24)), endTime(at(10, 30))], ['01:00', '24:00', '10:30'])
  assert.equal(timeRange(at(23), at(25)), '23:00 – 1:00')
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

test('연 보기 기록량 — 날짜마다 일정·할 일 수, 여러 날 일정은 걸친 날마다, 매일 반복·날짜 없는 것은 빼고', async () => {
  const { countByDate, heatLevel } = await import('../src/renderer/src/calendar/model.ts')
  const c = countByDate([
    { id: 'a', text: '', done: false, date: '2026-03-01' },
    { id: 'b', text: '', done: true, date: '2026-03-01' },
    { id: 'e', text: '', done: false, kind: 'event', date: '2026-03-01', endDate: '2026-03-03' },
    { id: 'r', text: '', done: false, date: '2026-03-02', repeat: 'daily' },
    { id: 'n', text: '', done: false },
  ])
  assert.deepEqual(Object.fromEntries(c), { '2026-03-01': 3, '2026-03-02': 1, '2026-03-03': 1 })
  assert.deepEqual([0, 1, 2, 3, 4, 8].map(n => heatLevel(n, 8)), [0, 1, 1, 2, 2, 4])
})

test('연 요약 — 그해만 합치고, 가장 바쁜 달·날은 같으면 앞의 것', async () => {
  const { yearSummary } = await import('../src/renderer/src/calendar/model.ts')
  const c = new Map([['2026-03-01', 2], ['2026-03-05', 3], ['2026-05-02', 3], ['2025-12-31', 9]])
  assert.deepEqual(yearSummary(c, 2026), { total: 8, busiestMonth: '2026-03', busiestDay: '2026-03-05' })
  assert.deepEqual(yearSummary(new Map(), 2026), { total: 0, busiestMonth: null, busiestDay: null })
})

test('색별 시간 — 그해에 시간을 잡은 것만 색마다 더해 많은 순으로, 색 없는 것은 기본 색으로, 예전 색은 지금 색으로', async () => {
  const { minutesByColor } = await import('../src/renderer/src/calendar/model.ts')
  const todos = [
    { id: 'a', text: '', done: false, kind: 'event', date: '2026-03-01', start: '09:00', end: '10:00' },                     // 색 없음 → 둘째 색
    { id: 'b', text: '', done: true, date: '2026-03-02', start: '13:00', end: '15:30', color: '#B' },
    { id: 'c', text: '', done: false, kind: 'event', date: '2026-03-03', start: '10:00', end: '10:30', color: '#f0883e' },  // 예전 주황
    { id: 'd', text: '', done: false, date: '2026-03-04', start: '09:00', end: '10:00' },                                    // 색 없는 할 일 → 첫 색
    { id: 'e', text: '', done: false, kind: 'event', date: '2026-03-05', color: '#B' },                                       // 종일
    { id: 'f', text: '', done: false, kind: 'event', date: '2025-12-31', start: '09:00', end: '10:00', color: '#B' },        // 다른 해
  ]
  assert.deepEqual(minutesByColor(todos, '2026-01-01', '2026-12-31', ['#BBC9E2', '#B', '#F2C4A0', '#D9D9D9']), [
    { color: '#B', event: 0, task: 150 },
    { color: '#BBC9E2', event: 60, task: 0 },
    { color: '#D9D9D9', event: 0, task: 60 },
    { color: '#F2C4A0', event: 30, task: 0 },
  ])
  // 같은 색의 일정과 할 일은 한 줄에 나눠 센다
  const mixed = [...todos, { id: 'g', text: '', done: false, kind: 'event', date: '2026-03-06', start: '09:00', end: '09:45', color: '#B' }]
  assert.deepEqual(minutesByColor(mixed, '2026-01-01', '2026-12-31', ['#B'])[0], { color: '#B', event: 45, task: 150 })
})

test('여러 날 막대 — 그 줄에서 몇 번째 칸인지와 칸 수, 줄 밖으로 나간 부분은 뺀다', async () => {
  const { chipRun } = await import('../src/renderer/src/calendar/model.ts')
  const e = { id: 'e', text: '', done: false, kind: 'event', date: '2026-03-05', endDate: '2026-03-10' }
  assert.deepEqual(chipRun(e, '2026-03-06', '2026-03-01', '2026-03-07'), { k: 1, n: 3 })   // 첫 줄: 5~7일
  assert.deepEqual(chipRun(e, '2026-03-08', '2026-03-08', '2026-03-14'), { k: 0, n: 3 })   // 다음 줄: 8~10일
  assert.equal(chipRun({ ...e, endDate: undefined }, '2026-03-05', '2026-03-01', '2026-03-07'), undefined)
})

test('끝 날짜 늘리기 — 시작일 뒤로는 그 날까지, 시작일이나 그 앞이면 하루짜리로', async () => {
  const { stretchTo, lastDayOf } = await import('../src/renderer/src/calendar/model.ts')
  const e = { id: 'e', text: '', done: false, kind: 'event', date: '2026-03-02' }
  assert.equal(stretchTo(e, '2026-03-04').endDate, '2026-03-04')
  assert.equal(lastDayOf(stretchTo(e, '2026-03-04')), '2026-03-04')
  assert.deepEqual(stretchTo({ ...e, endDate: '2026-03-04' }, '2026-03-02'), e)
  assert.deepEqual(stretchTo({ ...e, endDate: '2026-03-04' }, '2026-03-01'), e)
  assert.equal(lastDayOf(e), '2026-03-02')
})

test('하루 목록 — 종일 다음 시간 순, eventsAndBlocks 면 시간 없는 할 일은 뺀다', async () => {
  const { dayItems } = await import('../src/renderer/src/calendar/model.ts')
  const todos = [
    { id: 't', text: '', done: false, date: '2026-03-01' },
    { id: 'b', text: '', done: false, date: '2026-03-01', start: '09:00', end: '10:00' },
    { id: 'e', text: '', done: false, kind: 'event', date: '2026-03-01' },
    { id: 'sub', text: '', done: false, date: '2026-03-01', parentId: 't' },
  ]
  assert.deepEqual(dayItems(todos, '2026-03-01').map(x => [x.todo.id, x.time]), [['e', null], ['t', null], ['b', '9:00']])
  assert.deepEqual(dayItems(todos, '2026-03-01', true).map(x => x.todo.id), ['e', 'b'])
})

test('색으로 걸러 보기 — 그 색이 아닌 것은 흐리게, 날짜별 수도 그 색만', async () => {
  const { EVENT_COLORS, offFocus } = await import('../src/renderer/src/types/todo.ts')
  const { countByDate } = await import('../src/renderer/src/calendar/model.ts')
  const [gray, blue, red] = EVENT_COLORS
  const event = { id: 'e', text: '', done: false, kind: 'event', date: '2026-03-01', endDate: '2026-03-02' }  // 색 없음 → 둘째 색
  const redEvent = { id: 'r', text: '', done: false, kind: 'event', date: '2026-03-02', color: red }
  const block = { id: 'b', text: '', done: false, date: '2026-03-02', start: '09:00', end: '10:00' }           // 색 없는 블록 → 첫 색
  const task = { id: 't', text: '', done: false, date: '2026-03-02' }                                         // 시간 없는 할 일 — 색 없음
  assert.equal(offFocus(event, null), false)
  assert.deepEqual([event, redEvent, block, task].map(t => offFocus(t, blue)), [false, true, true, true])
  assert.equal(offFocus(block, gray), false)
  const todos = [event, redEvent, block, task]
  assert.deepEqual([...countByDate(todos)], [['2026-03-01', 1], ['2026-03-02', 4]])
  assert.deepEqual([...countByDate(todos, blue)], [['2026-03-01', 1], ['2026-03-02', 1]])
  assert.deepEqual([...countByDate(todos, red)], [['2026-03-02', 1]])
})

test('2일 보기 — 보이는 날을 고르면 그대로, 밖이면 고른 날을 오른쪽에', () => {
  for (const d of ['2026-12-31', '2027-01-01']) assert.equal(twoDayStart('2026-12-31', d), '2026-12-31')
  assert.equal(twoDayStart('2026-12-31', '2027-01-02'), '2027-01-01')
  assert.equal(twoDayStart('2026-12-31', '2026-12-30'), '2026-12-29')
})

test('끝 끌기 — 다음 날 칸의 시작 시각보다 이른 곳이면 자정을 넘긴다', () => {
  const end = (start, at, next, tail = false) => resizeEnd(start, at, 15, next, tail)
  assert.equal(end(at(22), at(23), false), at(23))
  assert.equal(end(at(22), at(1), true), at(25))
  assert.equal(end(at(10), at(11), true), at(11))        // 옆 칸으로 조금 벗어난 것 — 같은 날
  assert.equal(end(at(22), at(1), false), at(22, 15))    // 시작보다 앞 — 최소 길이
  assert.equal(end(at(22), at(26), false), at(24))       // 화면 아래로 벗어나도 자정까지
  assert.equal(end(at(22), at(23), true, true), at(45, 45))  // 넘어온 조각 — 24시간 미만
  assert.equal(end(at(22), at(0), true), at(24))
})

test('시작 끌기 — 끝은 그대로, 앞날 칸의 끝 시각보다 늦은 곳이면 앞날에 시작한다', () => {
  const start = (end, at, side = 0) => resizeStart(end, at, 15, side)
  assert.equal(start(at(11), at(9)), at(9))
  assert.equal(start(at(11), at(12)), at(10, 45))        // 끝보다 뒤 — 최소 길이
  assert.equal(start(at(11), at(-1)), 0)                 // 화면 위로 벗어나도 0시까지
  assert.equal(start(at(11), at(10), -1), at(10))        // 옆 칸으로 조금 벗어난 것 — 같은 날
  assert.equal(start(at(2), at(22), -1), at(-2))
  assert.equal(start(at(25), at(0)), at(1, 15))          // 자정을 넘긴 일정 — 24시간 미만
  assert.equal(start(at(26), at(24)), at(23, 45))        // 아래로 벗어나도 시작한 날 안에서
  assert.equal(start(at(26), at(1), 1), at(25))
  assert.equal(start(at(26), at(21), 1), at(21))
})

test('시작을 끈 결과 저장 — 날짜는 시작하는 날이 바뀔 때만 바뀐다', () => {
  assert.deepEqual(startPatch('2026-12-22', at(9), at(11)), { start: '09:00', end: '11:00' })
  assert.deepEqual(startPatch('2026-12-22', at(22), at(26)), { start: '22:00', end: '02:00' })
  assert.deepEqual(startPatch('2027-01-01', at(-2), at(2)), { date: '2026-12-31', start: '22:00', end: '02:00' })
  assert.deepEqual(startPatch('2026-12-31', at(25), at(26)), { date: '2027-01-01', start: '01:00', end: '02:00' })
})

test('보이는 날에 걸친 것만 선택으로 친다 — 여러 날 일정과 자정을 넘긴 블록의 다음 날 조각 포함', () => {
  const days = ['2026-12-22', '2026-12-23']
  const shows = t => showsIn({ id: 'a', text: '', done: false, ...t }, days)
  assert.equal(shows({ date: '2026-12-22', start: '09:00', end: '10:00' }), true)
  assert.equal(shows({ date: '2026-12-21', start: '09:00', end: '10:00' }), false)
  assert.equal(shows({ date: '2026-12-24' }), false)
  assert.equal(shows({ date: '2026-12-20', endDate: '2026-12-22' }), true)
  assert.equal(shows({ date: '2026-12-20', endDate: '2026-12-21' }), false)
  assert.equal(shows({ date: '2026-12-21', start: '22:00', end: '02:00' }), true)
  assert.equal(shows({ date: '2026-12-21', start: '22:00', end: '24:00' }), false)
  assert.equal(shows({}), false)
})

test('손으로 적은 시각 읽기 — 구분 기호는 없어도 되고, 하루를 벗어나거나 글자면 읽지 않는다', () => {
  assert.deepEqual(['9', '930', '9:30', ' 0935 ', '14.05', '24:00', '0'].map(readTime), [at(9), at(9, 30), at(9, 30), at(9, 35), at(14, 5), at(24), 0])
  assert.deepEqual(['', '9:', '960', '24:05', '25', '아홉 시', '9:5'].map(readTime), Array(7).fill(null))
})

test('시각을 5분씩 옮기기 — 맞지 않던 시각은 가까운 단위로, 0시 아래로는 가지 않는다', () => {
  assert.deepEqual([stepTime(at(10), 1), stepTime(at(10), -1), stepTime(at(10, 3), 1), stepTime(at(10, 3), -1), stepTime(0, -1)],
    [at(10, 5), at(9, 55), at(10, 5), at(10), 0])
})

test('막대에서 시작을 바꾸면 길이를 지키고, 끝을 바꾸면 길이가 바뀐다 (자정을 넘길 수 있다)', () => {
  assert.deepEqual(moveStart({ start: at(9), end: at(10, 30) }, at(14, 5)), { start: '14:05', end: '15:35' })
  assert.deepEqual(moveStart({ start: at(9), end: at(10) }, at(23, 30)), { start: '23:30', end: '00:30' })
  assert.deepEqual(moveStart({ start: at(9), end: at(10) }, at(23)), { start: '23:00', end: '24:00' })
  assert.deepEqual(moveStart({ start: 0, end: at(24) }, at(8)), { start: '08:00', end: '24:00' })
  assert.deepEqual(withEnd(at(9), at(9, 25)), { start: '09:00', end: '09:25' })
  assert.deepEqual(withEnd(at(22), at(1)), { start: '22:00', end: '01:00' })
  assert.deepEqual([withEnd(at(9), 0), withEnd(0, 0)].map(t => t.end), ['24:00', '24:00'])
  assert.deepEqual(withEnd(at(22), at(25)), { start: '22:00', end: '01:00' })
  assert.equal(withEnd(at(9), at(9)), null)
})

test('미니 캘린더의 색 점 — 겹치지 않게 셋까지, 시간 없는 할 일은 빼고 여러 날 일정은 날마다', async () => {
  const { dayColors } = await import('../src/renderer/src/calendar/model.ts')
  const todos = [
    ev('trip', { endDate: D2, color: '#CAE0B8' }),
    ev('a', { start: '09:00', end: '10:00' }), ev('b', { start: '11:00', end: '12:00' }),
    ev('c', { start: '13:00', end: '14:00', color: '#F7A3A7' }), ev('d', { start: '15:00', end: '16:00', color: '#EEDC9A' }),
    task('t', { date: D3 }), task('block', { date: D3, start: '09:00', end: '10:00' }),
  ]
  assert.deepEqual([...dayColors(todos, [D1, D2, D3])], [[D1, ['#CAE0B8', '#BBC9E2', '#F7A3A7']], [D2, ['#CAE0B8']], [D3, ['#D9D9D9']]])
})

test('색별 시간 — 겹친 시간은 한 번만 세어 나누고, 정한 때까지만 센다', async () => {
  const { minutesByColor } = await import('../src/renderer/src/calendar/model.ts')
  const ev = (id, start, end, color) => ({ id, text: '', done: false, kind: 'event', date: '2026-12-24', start, end, color })
  const day = (todos, until) => minutesByColor(todos, '2026-12-24', '2026-12-24', ['#A', '#B'], until)
  const both = [ev('a', '10:00', '12:00', '#A'), ev('b', '11:00', '12:00', '#B')]
  assert.deepEqual(day(both), [{ color: '#A', event: 90, task: 0 }, { color: '#B', event: 30, task: 0 }])
  assert.deepEqual(day([both[0], { ...both[0], id: 'c' }]), [{ color: '#A', event: 120, task: 0 }])
  assert.deepEqual(day(both, { day: '2026-12-24', min: 11 * 60 }), [{ color: '#A', event: 60, task: 0 }])
  assert.deepEqual(day(both, { day: '2026-12-23', min: 0 }), [])
  // 맞닿은 것은 겹친 것이 아니다, 자정을 넘긴 것은 시작한 날에
  assert.deepEqual(day([ev('a', '10:00', '11:00', '#A'), ev('b', '11:00', '12:00', '#A'), ev('n', '23:00', '01:00', '#B')]),
    [{ color: '#A', event: 120, task: 0 }, { color: '#B', event: 120, task: 0 }])
})

test('월 보기에서 묶을 작업 — 시간을 잡아 끝낸 할 일. 일정, 안 끝낸 것, 시간 없는 것, 색을 따로 고른 것은 아니다', () => {
  const t = { start: '09:00', end: '10:00', done: true }
  assert.equal(isWorkBlock(task('a', t)), true)
  assert.equal(isWorkBlock(task('a', { ...t, color: '#8a8a8a' })), true)  // 예전 회색
  assert.equal(isWorkBlock(task('a', { ...t, color: '#CAE0B8' })), false)
  assert.equal(isWorkBlock(task('a', { ...t, color: '#CAE0B8', work: [] })), true)
  assert.equal(isWorkBlock(task('a', { ...t, done: false })), false)
  assert.equal(isWorkBlock(task('a', { done: true })), false)
  assert.equal(isWorkBlock(ev('a', t)), false)
})

test('묶은 작업의 시간 — 겹친 시간은 한 번만', () => {
  const span = (from, to) => ({ from: at(from), to: at(to) })
  assert.equal(coveredMinutes([]), 0)
  assert.equal(coveredMinutes([span(13, 14), span(9, 11), span(10, 12), span(9, 10)]), 240)
})

test('주 보기 — 겹치거나 맞닿는 작업 블록을 한 블록으로 합친다', () => {
  const more = (name, rest) => `${name} 외 ${rest}건`
  const work = (id, start, end, extra) => task(id, { done: true, start, end, ...extra })
  const merge = (todos, parents = []) => mergeWorks(todos, id => parents.includes(id), more)
  const spans = r => r.todos.map(t => [t.text, t.start, t.end])

  const event = ev('회의', { start: '10:30', end: '11:30' })
  const a = work('가', '10:00', '11:00')
  const b = work('나', '10:40', '12:00')
  const c = work('다', '12:00', '12:30')   // 나의 끝에 맞닿음
  const d = work('라', '14:00', '15:00')   // 떨어져 있음
  const r = merge([c, event, a, d, b])
  assert.deepEqual(spans(r), [['회의', '10:30', '11:30'], ['라', '14:00', '15:00'], ['나 외 2건', '10:00', '12:30']])
  assert.deepEqual([...r.groups.values()], [[a, b, c]])  // 안의 블록은 저장된 그대로
  assert.deepEqual(r.todos[2].work.map(w => w.name), ['가', '나', '다'])

  // 다른 날, 안 끝낸 할 일, 하위 할 일이 있는 블록, 자정을 넘기는 블록은 합치지 않는다
  assert.equal(merge([a, { ...b, date: D2 }]).groups.size, 0)
  assert.equal(merge([a, { ...b, done: false }]).groups.size, 0)
  assert.equal(merge([a, b], ['나']).groups.size, 0)
  assert.equal(merge([work('밤', '23:00', '01:00'), work('밤2', '23:10', '23:50')]).groups.size, 0)

  // 예전에 합쳐서 확정한 블록 — 작업 수는 안에 든 것까지, 이름은 맨 앞의 것만. 고친 제목은 그대로 쓴다
  const old = work('old', '09:00', '12:00', { text: '막대 외 1건', work: [{ name: '글', project: 'p' }, { name: '막대', project: 'p' }] })
  assert.equal(merge([old, a]).todos[0].text, '막대 외 2건')
  assert.equal(merge([{ ...old, text: '릴리스' }, a]).todos[0].text, '릴리스 외 2건')
  // 같은 작업이 나뉘어 있으면 한 번만 센다
  const w = { work: [{ name: '가', project: 'p' }] }
  assert.equal(merge([work('1', '10:00', '11:00', { ...w, text: '가' }), work('2', '11:00', '11:30', { ...w, text: '가' })]).todos[0].text, '가')
})

test('돌아보기의 기간 — 하루·주·달·해와 견줄 앞 기간, 앞 기간은 오늘에 해당하는 날까지', async () => {
  const { reviewRange } = await import('../src/renderer/src/calendar/model.ts')
  setWeekStartDay(0)
  assert.deepEqual(reviewRange('day', '2026-12-24', '2026-12-24'),
    { from: '2026-12-24', to: '2026-12-24', before: { from: '2026-12-17', to: '2026-12-17', until: '2026-12-17' } })
  assert.deepEqual(reviewRange('week', '2026-12-24', '2026-12-24'),
    { from: '2026-12-20', to: '2026-12-26', before: { from: '2026-12-13', to: '2026-12-19', until: '2026-12-17' } })
  assert.deepEqual(reviewRange('month', '2026-03-05', '2026-03-31'),
    { from: '2026-03-01', to: '2026-03-31', before: { from: '2026-02-01', to: '2026-02-28', until: '2026-02-28' } })
  assert.deepEqual(reviewRange('month', '2027-01-10', '2027-01-10').before, { from: '2026-12-01', to: '2026-12-31', until: '2026-12-10' })
  assert.deepEqual(reviewRange('year', '2028-06-01', '2028-02-29'),
    { from: '2028-01-01', to: '2028-12-31', before: { from: '2027-01-01', to: '2027-12-31', until: '2027-02-28' } })
})

test('D-day — 가까운 것부터, 반복은 다음 회차로, 여러 날 일정은 끝날 때까지 0, 지난 것은 뺀다', () => {
  const ev = (id, date, extra = {}) => ({ id, text: id, kind: 'event', done: false, dday: true, date, ...extra })
  const all = [
    ev('마감', '2027-01-04'),
    ev('생일', '2020-12-30', { every: 'year' }),
    ev('여행', '2026-12-23', { endDate: '2026-12-26' }),
    ev('지난 것', '2026-12-24'),
    ev('끝난 반복', '2026-12-01', { every: 'week', until: '2026-12-20' }),
    ev('표시 안 함', '2026-12-28', { dday: undefined }),
  ]
  assert.deepEqual(ddays(all, '2026-12-25').map(d => [d.todo.text, d.left]), [['여행', 0], ['생일', 5], ['마감', 10]])
  assert.equal(ddays(all, '2026-12-25')[1].todo.id, '생일@2026-12-30')
  assert.deepEqual(ddays([ev('오늘', '2026-12-25')], '2026-12-25').map(d => d.left), [0])
})

test('하위 항목 고치기 — 더하고, 바꾸고, 비우면 빼고, 여러 줄은 한 줄에 하나씩', () => {
  assert.deepEqual(editItems([], null, ' 빛달 \n\n엔씨  에이\r\n'), ['빛달', '엔씨 에이'])
  assert.deepEqual(editItems(['a', 'b'], 1, 'c'), ['a', 'c'])
  assert.deepEqual(editItems(['a', 'b'], 0, ' '), ['b'])
  assert.equal(editItems(['a'], 0, ''), undefined)
})

test('하위 항목을 펼친 일정은 여러 날 일정 아래에 놓는다 — 위의 빈 자리를 메우지 않는다', () => {
  const todos = [
    { id: 'a', text: '', done: false, kind: 'event', date: '2026-12-07', endDate: '2026-12-08' },
    { id: 'b', text: '', done: false, kind: 'event', date: '2026-12-08', endDate: '2026-12-09' },
    { id: 'open', text: '', done: false, kind: 'event', date: '2026-12-09', items: ['x'] },
  ]
  const week = ['2026-12-07', '2026-12-08', '2026-12-09']
  const ids = unfolded => buildDays(todos, week, unfolded)['2026-12-09'].allDay.map(t => t.id.startsWith(GAP_ID) ? 'gap' : t.id)
  assert.deepEqual(ids(), ['open', 'b'])
  assert.deepEqual(ids(t => !!t.items), ['gap', 'b', 'open'])
})
