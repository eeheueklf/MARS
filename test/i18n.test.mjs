// 글(한국어·영어) 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { STRINGS, resolveLang } from '../src/shared/i18n.ts'

test("'시스템'이면 OS 언어가 한국어일 때만 한국어", () => {
  assert.equal(resolveLang('system', 'ko-KR'), 'ko')
  assert.equal(resolveLang('system', 'ko'), 'ko')
  assert.equal(resolveLang('system', 'en-US'), 'en')
  assert.equal(resolveLang('system', 'ja'), 'en')
  assert.equal(resolveLang('system', ''), 'en')
  assert.equal(resolveLang('en', 'ko-KR'), 'en')
  assert.equal(resolveLang('ko', 'en-US'), 'ko')
})

// 두 언어에 같은 이름의 글이 모두 있고, 빈 글이 없다
test('한국어와 영어의 글이 짝이 맞는다', () => {
  const shape = (v, path = '') => (typeof v === 'object' && !Array.isArray(v)
    ? Object.keys(v).sort().flatMap(k => shape(v[k], `${path}.${k}`))
    : [`${path}:${Array.isArray(v) ? `array${v.length}` : typeof v}`])
  assert.deepEqual(shape(STRINGS.en), shape(STRINGS.ko))
  const empties = (v, path = '') => (typeof v === 'string' ? (v ? [] : [path])
    : typeof v === 'object' ? Object.keys(v).flatMap(k => empties(v[k], `${path}.${k}`)) : [])
  assert.deepEqual([...empties(STRINGS.ko), ...empties(STRINGS.en)], [])
})

test('날짜·시간 글', () => {
  const { ko, en } = STRINGS
  const d = new Date(2026, 11, 10)  // 2026-12-10 목요일
  assert.equal(ko.date.shortDate(d), '12월 10일 (목)')
  assert.equal(en.date.shortDate(d), 'Thu, Dec 10')
  assert.equal(ko.date.monthTitle(2026, 12), '2026년 12월')
  assert.equal(en.date.monthTitle(2026, 12), 'December 2026')
  assert.equal(ko.date.rangeTitle(new Date(2026, 10, 29), new Date(2026, 11, 5)), '2026년 11월 – 12월')
  assert.equal(en.date.rangeTitle(new Date(2026, 10, 29), new Date(2026, 11, 5)), 'Nov – Dec 2026')
  assert.equal(en.date.rangeTitle(new Date(2026, 11, 27), new Date(2027, 0, 2)), 'Dec 2026 – Jan 2027')
  assert.equal(en.date.rangeTitle(d, d), 'December 2026')
  assert.equal(ko.date.rangeShort(12, 12), '12월')
  assert.equal(ko.date.rangeShort(12, 1), '12–1월')
  assert.equal(en.date.rangeShort(12, 12), 'Dec')
  assert.equal(en.date.rangeShort(11, 12), 'Nov–Dec')
  assert.deepEqual([1, 11, 12, 13, 23].map(ko.date.hour), ['오전 1시', '오전 11시', '오후 12시', '오후 1시', '오후 11시'])
  assert.deepEqual([1, 11, 12, 13, 23].map(en.date.hour), ['1 AM', '11 AM', '12 PM', '1 PM', '11 PM'])
  assert.deepEqual([45, 60, 80].map(ko.date.duration), ['45분', '1시간', '1시간 20분'])
  assert.deepEqual([45, 60, 80].map(en.date.duration), ['45m', '1h', '1h 20m'])
  assert.deepEqual([1, 7].map(en.date.days), ['1 day', '7 days'])
})

test('며칠에 걸친 날과 지난주 견주기', () => {
  const { ko, en } = STRINGS
  const d = (m, day) => new Date(2026, m - 1, day)
  assert.deepEqual([ko.date.span(d(12, 24), d(12, 24)), ko.date.span(d(12, 24), d(12, 26)), ko.date.span(d(11, 30), d(12, 2))], ['12월 24일', '12월 24일 – 26일', '11월 30일 – 12월 2일'])
  assert.deepEqual([en.date.span(d(12, 24), d(12, 26)), en.date.span(d(11, 30), d(12, 2))], ['Dec 24 – 26', 'Nov 30 – Dec 2'])
  assert.equal(ko.review.compare('week', '목요일', '2시간', true), '지난주보다 2시간 많아요')
  assert.equal(ko.review.compare('day', '목요일', null, false), '지난주 목요일과 같아요')
  assert.equal(ko.review.compare('month', '목요일', null, false, false), '지난달과 같아요')
  assert.equal(ko.review.compare('year', '목요일', null, false, true), '지난해 이맘때와 같아요')
  assert.equal(en.review.compare('month', 'Thursday', '2h', true), '2h more than last month')
  assert.equal(en.review.compare('day', 'Thursday', '2h', false), '2h less than last Thursday')
})
