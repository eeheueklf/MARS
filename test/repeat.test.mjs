// 반복 일정 시험 (회차 펼치기, 이 날만·이 날부터·모두 고치고 지우기) — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { editOccurrence, expandRepeats, findItem, nearestOccurrence, nthDate, removeOccurrence, setRepeat, setUntil } from '../src/shared/repeat.ts'

const weekly = (extra = {}) => ({ id: 'w', text: '회의', kind: 'event', done: false, date: '2026-12-03', start: '10:00', end: '11:00', every: 'week', ...extra })
const other = { id: 'x', text: '점심', kind: 'event', done: false, date: '2026-12-10' }
const dates = (all, from = '2026-12-01', to = '2026-12-31') => expandRepeats(all, from, to).filter(t => t.date >= from && t.date <= to).map(t => t.date).sort()

test('매주·매월·매년 — 그 달에 없는 날은 그 달의 마지막 날', () => {
  assert.equal(nthDate('2026-12-03', 'week', 5), '2027-01-07')
  assert.deepEqual([0, 1, 2, 3].map(n => nthDate('2026-12-31', 'month', n)), ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31'])
  assert.deepEqual([1, 4].map(n => nthDate('2024-02-29', 'year', n)), ['2025-02-28', '2028-02-29'])
})

test('보이는 날의 회차만 펼친다 — 건너뛴 날과 끝난 뒤는 빼고, 반복이 아닌 것은 그대로', () => {
  assert.deepEqual(dates([weekly()]), ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-24', '2026-12-31'])
  assert.deepEqual(dates([weekly({ skip: ['2026-12-10'], until: '2026-12-24' })]), ['2026-12-03', '2026-12-17', '2026-12-24'])
  assert.deepEqual(dates([weekly()], '2026-11-01', '2026-11-30'), [])
  assert.deepEqual(dates([weekly()], '2046-12-06', '2046-12-06'), ['2046-12-06'])
  const plain = [other]
  assert.equal(expandRepeats(plain, '2026-12-01', '2026-12-31'), plain)
})

test('여러 날 일정은 앞에서 시작해 걸친 회차도 펼친다', () => {
  const trip = weekly({ start: undefined, end: undefined, endDate: '2026-12-06' })
  const [first] = expandRepeats([trip], '2026-12-13', '2026-12-13')
  assert.deepEqual([first.id, first.date, first.endDate], ['w@2026-12-10', '2026-12-10', '2026-12-13'])
})

test('id 로 회차 찾기 — 없는 회차는 없다', () => {
  const all = [weekly({ skip: ['2026-12-10'] }), other]
  assert.equal(findItem(all, 'w@2026-12-17').date, '2026-12-17')
  assert.equal(findItem(all, 'w@2026-12-10'), undefined)
  assert.equal(findItem(all, 'w@2026-12-18'), undefined)
  assert.equal(findItem(all, 'x'), other)
})

test('가까운 회차 — 오늘 뒤로 가장 가까운 것, 끝났으면 마지막 것', () => {
  assert.equal(nearestOccurrence(weekly({ skip: ['2026-12-17'] }), '2026-12-12').date, '2026-12-24')
  assert.equal(nearestOccurrence(weekly({ until: '2026-12-20', skip: ['2026-12-17'] }), '2027-05-01').date, '2026-12-10')
  assert.equal(nearestOccurrence(weekly(), '2026-01-01').date, '2026-12-03')
})

test('이 날만 고치면 그 회차를 떼어 낸다', () => {
  const r = editOccurrence([weekly(), other], 'w@2026-12-10', { start: '15:00', end: '16:00' }, 'one', 'new')
  assert.equal(r.id, 'new')
  assert.deepEqual(r.all.map(t => t.id), ['w', 'new', 'x'])
  assert.deepEqual(r.all[0].skip, ['2026-12-10'])
  assert.deepEqual(r.all[1], { id: 'new', text: '회의', kind: 'event', done: false, date: '2026-12-10', start: '15:00', end: '16:00' })
})

test('바뀌는 것이 없으면 떼어 내지 않는다', () => {
  const all = [weekly()]
  assert.equal(editOccurrence(all, 'w@2026-12-10', { text: '회의' }, 'one', 'new').all, all)
})

test('이 날부터 고치면 지난 회차는 그대로 둔다', () => {
  const r = editOccurrence([weekly({ skip: ['2026-12-10', '2026-12-24'] })], 'w@2026-12-17', { date: '2026-12-18' }, 'after', 'new')
  assert.equal(r.id, 'new@2026-12-18')
  assert.deepEqual(dates([r.all[0]]), ['2026-12-03'])
  assert.deepEqual(dates([r.all[1]], '2026-12-01', '2027-01-08'), ['2026-12-18', '2027-01-01', '2027-01-08'])  // 건너뛴 24일은 25일로 옮겨 간다
})

test('모두 고치면 처음 회차와 건너뛴 날도 같이 옮긴다', () => {
  const r = editOccurrence([weekly({ skip: ['2026-12-10'] })], 'w@2026-12-17', { date: '2026-12-16', text: '정기 회의' }, 'all', 'new')
  assert.equal(r.id, 'w@2026-12-16')
  assert.equal(r.all.length, 1)
  assert.equal(r.all[0].text, '정기 회의')
  assert.deepEqual(dates(r.all), ['2026-12-02', '2026-12-16', '2026-12-23', '2026-12-30'])
})

test('모두 고칠 때 여러 날 일정의 길이도 맞춘다', () => {
  const trip = weekly({ start: undefined, end: undefined, endDate: '2026-12-04' })
  const { all } = editOccurrence([trip], 'w@2026-12-10', { endDate: '2026-12-12' }, 'all', 'new')
  assert.deepEqual([all[0].date, all[0].endDate], ['2026-12-03', '2026-12-05'])
  assert.equal('endDate' in editOccurrence([trip], 'w@2026-12-10', { endDate: undefined }, 'all', 'new').all[0], false)
})

test('지우기 — 이 날만, 이 날부터, 모두', () => {
  assert.deepEqual(dates(removeOccurrence([weekly()], 'w@2026-12-10', 'one')), ['2026-12-03', '2026-12-17', '2026-12-24', '2026-12-31'])
  assert.deepEqual(dates(removeOccurrence([weekly()], 'w@2026-12-17', 'after')), ['2026-12-03', '2026-12-10'])
  assert.deepEqual(removeOccurrence([weekly(), other], 'w@2026-12-03', 'after'), [other])
  assert.deepEqual(removeOccurrence([weekly(), other], 'w@2026-12-17', 'all'), [other])
})

test('반복 켜기·바꾸기·끄기 — 이 회차부터 바뀌고 지난 회차는 남는다', () => {
  const on = setRepeat([other], 'x', 'month', 'new')
  assert.equal(on.id, 'x@2026-12-10')
  assert.equal(on.all[0].every, 'month')
  const changed = setRepeat([weekly()], 'w@2026-12-17', 'month', 'new')
  assert.equal(changed.id, 'new@2026-12-17')
  assert.deepEqual(dates(changed.all, '2026-12-01', '2027-01-31'), ['2026-12-03', '2026-12-10', '2026-12-17', '2027-01-17'])
  const off = setRepeat([weekly()], 'w@2026-12-10', undefined, 'new')
  assert.equal(off.id, 'new')
  assert.deepEqual(dates(off.all), ['2026-12-03', '2026-12-10'])
  const offFirst = setRepeat([weekly()], 'w@2026-12-03', undefined, 'new')
  assert.deepEqual([offFirst.id, offFirst.all.length, 'every' in offFirst.all[0]], ['w', 1, false])
})

test('매일·평일마다·2주마다', () => {
  const nth = (first, every, ns) => ns.map(n => nthDate(first, every, n).slice(5))
  assert.deepEqual(nth('2026-12-30', 'day', [0, 1, 2]), ['12-30', '12-31', '01-01'])
  assert.deepEqual(nth('2026-12-03', 'biweek', [0, 1, 2]), ['12-03', '12-17', '12-31'])
  assert.deepEqual(nth('2026-12-10', 'weekday', [0, 1, 2, 5, 6, 7]), ['12-10', '12-11', '12-14', '12-17', '12-18', '12-21'])  // 목요일부터
  // 주말에 시작했으면 그 날과 그 뒤의 평일
  assert.deepEqual(nth('2026-12-12', 'weekday', [0, 1, 5, 6]), ['12-12', '12-14', '12-18', '12-21'])
  assert.deepEqual(nth('2026-12-13', 'weekday', [0, 1, 5, 6]), ['12-13', '12-14', '12-18', '12-21'])
})

test('어느 요일에 시작하든, 멀리 떨어진 기간만 펼쳐도 처음부터 편 것과 같다', () => {
  for (const every of ['day', 'weekday', 'biweek']) {
    for (let d = 7; d <= 13; d++) {
      const all = [weekly({ every, date: `2026-12-${String(d).padStart(2, '0')}` })]
      const whole = dates(all, '2026-12-01', '2027-03-31')
      for (const from of ['2027-02-01', '2027-02-06', '2027-02-07', '2027-02-10']) {
        assert.deepEqual(dates(all, from, '2027-02-28'), whole.filter(x => x >= from && x <= '2027-02-28'), `${every} ${d} ${from}`)
      }
      assert.equal(findItem(all, `w@${whole.at(-1)}`)?.date, whole.at(-1))
    }
  }
})

test('끝나는 날 — 일정 전체에 걸고, 주기를 바꿔도 남는다', () => {
  const ended = setUntil([weekly(), other], 'w@2026-12-10', '2026-12-20')
  assert.deepEqual(dates([ended[0]]), ['2026-12-03', '2026-12-10', '2026-12-17'])
  assert.equal(ended[1], other)
  const daily = setRepeat(ended, 'w@2026-12-17', 'day', 'new')
  assert.deepEqual(dates(daily.all.filter(t => t.id !== 'x')), ['2026-12-03', '2026-12-10', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
  assert.equal('until' in setUntil(ended, 'w@2026-12-10', undefined)[0], false)
  assert.equal('until' in setRepeat(ended, 'w@2026-12-03', undefined, 'new').all[0], false)
})
