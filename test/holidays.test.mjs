// 공휴일 표 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { holidaysOn } from '../src/shared/holidays.ts'
import { plusDays } from '../src/shared/repeat.ts'

const yearOf = year => {
  const out = []
  for (let d = `${year}-01-01`; d.startsWith(`${year}`); d = plusDays(d, 1)) if (holidaysOn(d).length) out.push(d.slice(5))
  return out
}

// 천문연구원 월력요항 자료의 2027년 공휴일
test('2027년 공휴일이 월력요항과 같다', () => {
  assert.deepEqual(yearOf(2027), [
    '01-01', '02-06', '02-07', '02-08', '02-09', '03-01', '05-01', '05-03', '05-05', '05-13', '06-06', '07-17', '07-19',
    '08-15', '08-16', '09-14', '09-15', '09-16', '10-03', '10-04', '10-09', '10-11', '12-25', '12-27',
  ])
})

test('노동절과 제헌절은 2026년부터, 겹친 날은 둘 다, 표에 없는 해는 비운다', () => {
  assert.deepEqual(['2025-07-17', '2026-07-17', '2025-05-01', '2026-05-01'].map(holidaysOn), [[], ['constitution'], [], ['labor']])
  assert.deepEqual(holidaysOn('2025-05-05'), ['children', 'buddha'])
  assert.deepEqual([holidaysOn('2019-12-25'), holidaysOn('2036-01-01')], [[], []])
})

test('대체공휴일은 주말이 아니다', () => {
  for (let y = 2020; y <= 2035; y++) {
    for (const d of yearOf(y)) {
      if (holidaysOn(`${y}-${d}`).includes('substitute')) assert.ok(![0, 6].includes(new Date(`${y}-${d}T00:00:00Z`).getUTCDay()), `${y}-${d}`)
    }
  }
})
