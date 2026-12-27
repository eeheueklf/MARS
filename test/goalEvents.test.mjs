// 목표와 주간 점검을 달력에 넣는 규칙 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as ge from '../src/renderer/src/calendar/goalEvents.ts'
import { checkWeek } from '../src/renderer/src/calendar/roadmap.ts'
import { expandRepeats } from '../src/shared/repeat.ts'

const START = '2027-01-03'
const run = (extra = {}) => ge.goalSpan({ id: 'run', area: 'me', name: '운동', plan: { kind: 'sum', per: 2, unit: '번', until: '2027-06' }, ...extra }, START)
const meet = (nth = 3, extra = {}) => ge.goalSpan({ id: 'meet', area: 'people', name: '모임', plan: { kind: 'date', nth, dow: 6, until: '2027-04' }, ...extra }, START)
const ids = () => { let n = 0; return () => `n${++n}` }
const days = (all, from, to) => expandRepeats(all, from, to).filter(t => t.date >= from && t.date <= to).map(t => t.date).sort()
const other = { id: 'x', text: '회의', done: false, kind: 'event', date: '2027-02-06' }
const THU_SAT = { days: [4, 6], start: '19:00' }

test('매주 목·토 — 목표가 끝나는 날까지 반복 일정 하나로 넣는다', () => {
  const all = ge.placeEvents([other], null, run(), THU_SAT, '2026-12-27', ids())
  assert.equal(all.length, 2)
  const [, t] = all
  assert.deepEqual([t.text, t.kind, t.goal, t.every, t.days, t.date, t.start, t.end, t.until], ['운동', 'event', 'run', 'week', [4, 6], '2027-01-02', '19:00', '20:00', run().until])
  assert.deepEqual(days(all.slice(1), '2027-01-01', '2027-01-10'), ['2027-01-02', '2027-01-07', '2027-01-09'])
  assert.deepEqual(ge.slotOf(all, run(), '2027-01-05'), THU_SAT)
  assert.equal(ge.slotOf(all, run(), '2027-08-01'), null)
})

test('바뀐 것이 없으면 그대로 — 두 번 넣지 않는다', () => {
  const all = ge.placeEvents([], null, run(), THU_SAT, '2027-01-01', ids())
  assert.equal(ge.placeEvents(all, run(), run(), { days: [6, 4], start: '19:00' }, '2027-02-10', ids()), all)
})

test('고치면 오늘부터만 바뀌고, 지난 회차와 달력에서 늘린 길이, 건너뛴 날은 남는다', () => {
  const [t] = ge.placeEvents([], null, run(), THU_SAT, '2027-01-01', () => 'old')
  const mine = { ...t, end: '20:30', color: '#CAE0B8', skip: ['2027-01-14', '2027-02-20'] }
  const all = ge.placeEvents([other, mine], run(), run({ name: '근력 운동' }), { days: [2, 6], start: '07:00' }, '2027-02-10', () => 'new')
  assert.deepEqual(all.map(x => [x.id, x.text, x.start, x.end]), [['x', '회의', undefined, undefined], ['old', '운동', '19:00', '20:30'], ['new', '근력 운동', '07:00', '08:30']])
  assert.equal(all[1].until, '2027-02-09')
  assert.equal(all[2].color, '#CAE0B8')
  assert.deepEqual(all[2].skip, ['2027-02-20'])
  assert.deepEqual(days(all.slice(1), '2027-02-04', '2027-02-23'), ['2027-02-04', '2027-02-06', '2027-02-13', '2027-02-16', '2027-02-23'])
})

test('달력에서 고친 이름과 끝나는 날은 목표에서 바꾸지 않는 한 덮지 않는다', () => {
  const [t] = ge.placeEvents([], null, run(), THU_SAT, '2027-01-01', () => 'old')
  const all = ge.placeEvents([{ ...t, text: '헬스장', until: '2027-03-31' }], run(), run({ name: '근력 운동' }), { days: [4, 6], start: '20:00' }, '2027-02-10', () => 'new')
  assert.deepEqual([all[1].text, all[1].until], ['헬스장', '2027-03-31'])
  const longer = run({ plan: { kind: 'sum', per: 2, unit: '번', until: '2027-09' } })
  assert.equal(ge.placeEvents([t], run(), longer, THU_SAT, '2027-02-10', () => 'new').at(-1).until, longer.until)
})

test('빼거나 목표를 끝내면 앞으로 것만 없어진다', () => {
  const all = ge.placeEvents([other], null, run(), THU_SAT, '2027-01-01', ids())
  assert.deepEqual(days(ge.placeEvents(all, run(), run(), null, '2027-01-09', ids()).slice(1), '2027-01-01', '2027-12-31'), ['2027-01-02', '2027-01-07'])
  assert.deepEqual(ge.placeEvents(all, run(), run(), null, '2027-01-01', ids()), [other])
  const ended = ge.placeEvents(all, run(), run({ ended: '2027-01-09' }), THU_SAT, '2027-01-09', ids())
  assert.deepEqual(days(ended.slice(1), '2027-01-01', '2027-12-31'), ['2027-01-02', '2027-01-07', '2027-01-09'])
})

test('셋째 토요일 — 남은 날마다 하나씩, 달력에서 옮기거나 지운 달은 그대로 둔다', () => {
  const all = ge.placeEvents([], null, meet(), { days: [] }, '2027-01-20', ids())
  assert.deepEqual(all.map(t => [t.id, t.date, t.start]), [['n1', '2027-02-20', undefined], ['n2', '2027-03-20', undefined], ['n3', '2027-04-17', undefined]])
  assert.deepEqual(ge.slotOf(all, meet(), '2027-01-20'), { days: [], start: undefined })
  const mine = [{ ...all[0], date: '2027-02-21' }, all[2]]  // 2월은 일요일로 옮기고 3월은 지웠다
  const next = ge.placeEvents(mine, meet(), meet(1), { days: [], start: '18:00' }, '2027-01-20', ids())
  assert.deepEqual(next.map(t => [t.date, t.start, t.end]), [['2027-02-21', '18:00', '19:00'], ['2027-04-03', '18:00', '19:00']])
  assert.deepEqual(ge.placeEvents(all, meet(), meet(), null, '2027-03-01', ids()).map(t => t.date), ['2027-02-20'])
})

test('매주에서 매달로, 매달에서 매주로 바꾸면 앞으로 것이 바뀐다', () => {
  const weekly = ge.placeEvents([], null, run({ id: 'meet' }), THU_SAT, '2027-01-01', ids())
  const monthly = ge.placeEvents(weekly, run({ id: 'meet' }), meet(), { days: [] }, '2027-02-01', () => 'm')
  assert.deepEqual(days(monthly, '2027-01-28', '2027-04-30'), ['2027-01-28', '2027-01-30', '2027-02-20', '2027-03-20', '2027-04-17'])
  const back = ge.placeEvents(monthly, meet(), run({ id: 'meet' }), { days: [1] }, '2027-03-01', () => 'w')
  assert.deepEqual(days(back, '2027-02-01', '2027-03-10'), ['2027-02-20', '2027-03-01', '2027-03-08'])
})

test('점검 요일 — 해마다 따로, 그해 끝까지', () => {
  const span = ge.reviewSpan(2027, '주간 점검')
  const all = ge.placeEvents([], span, span, { days: [0], start: '21:00' }, '2026-12-27', ids())
  assert.deepEqual([all[0].date, all[0].until, all[0].days], ['2027-01-03', '2027-12-31', undefined])
  assert.deepEqual(ge.slotOf(all, span, '2027-05-01'), { days: [0], start: '21:00' })
  assert.equal(ge.slotOf(all, ge.reviewSpan(2028, '주간 점검'), '2027-12-29'), null)
})

test('점검 요일이 한 주의 첫머리면 그날까지는 앞의 주를 연다', () => {
  assert.equal(checkWeek(START, 11, '2027-03-14', 0), 10)  // 일요일 점검, 일요일에
  assert.equal(checkWeek(START, 11, '2027-03-15', 0), 11)
  assert.equal(checkWeek(START, 11, '2027-03-20', 6), 11)
  assert.equal(checkWeek(START, 11, '2027-03-14', 6), 11)
  assert.equal(checkWeek(START, 1, '2027-01-03', 0), 1)
})
