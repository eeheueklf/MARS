// 빠른 검색 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { searchRecords } from '../src/renderer/src/calendar/search.ts'

const TODAY = '2026-12-24'
const records = {
  todos: [
    { id: 'old', text: '주간 회의', done: false, kind: 'event', date: '2026-11-02', start: '10:00', end: '11:00' },
    { id: 'near', text: '주간 회의', done: false, kind: 'event', date: '2026-12-21', start: '10:00', end: '11:00' },
    { id: 'mid', text: '팀 주간 정리', done: false, date: TODAY },
    { id: 'daily', text: 'Drink water', done: false, repeat: 'daily', date: TODAY },
  ],
  notes: [
    { id: 'n1', content: '장보기\n우유, 주간 식단에 쓸 달걀', createdAt: '', updatedAt: '', pinned: false },
    { id: 'n2', content: '주간 숨긴 것', createdAt: '', updatedAt: '', pinned: false, archived: true },
  ],
  wiki: [
    { id: 'w1', type: 'folder', parentId: null, title: '주간', order: 0, createdAt: '', updatedAt: '' },
    { id: 'w2', type: 'doc', parentId: null, title: '회고', order: 0, content: '# 지난 주\n좋았던 점', createdAt: '', updatedAt: '' },
  ],
  journals: [{ id: 'j1', date: '2026-12-23', content: '치과에 다녀온 뒤로 하루 종일 쉬었다. 저녁에는 주간 회의 준비.', createdAt: '', updatedAt: '' }],
}
const find = q => searchRecords(records, q, TODAY)
const ids = q => find(q).map(h => h.id)

test('제목이 그 말로 시작하는 것 → 제목에 있는 것 → 본문에 있는 것, 같으면 오늘에 가까운 날부터', () => {
  assert.deepEqual(ids('주간'), ['near', 'old', 'mid', 'j1', 'n1'])
})

test('낱말이 모두 들어 있어야 찾고, 빈 글은 아무것도 찾지 않는다', () => {
  assert.deepEqual(ids('회의 주간'), ['near', 'old', 'j1'])
  assert.deepEqual(ids('  '), [])
  assert.deepEqual(ids('없는말'), [])
})

test('대소문자와 풀린 한글 자모를 가리지 않는다', () => {
  assert.deepEqual(ids('DRINK'), ['daily'])
  assert.deepEqual(ids('회고'.normalize('NFD')), ['w2'])
})

test('본문에서 찾으면 그 언저리를 한 줄로 보인다', () => {
  assert.equal(find('좋았던')[0].snippet, '# 지난 주 좋았던 점')
  assert.match(find('저녁에는')[0].snippet, /^….*저녁에는 주간 회의 준비\.$/)
  assert.equal(find('장보기')[0].snippet, undefined)
})

test('매일 반복 할 일에는 날짜를 적지 않는다', () => {
  assert.equal(find('drink')[0].date, undefined)
})

test('지운 반복 할 일은 마지막으로 한 날로 찾는다', () => {
  const gone = { id: 'gone', text: 'Stretch', done: false, repeat: { every: 'day', from: '2026-12-01', ended: true }, completedDates: ['2026-12-05', '2026-12-03'] }
  const [hit] = searchRecords({ todos: [gone], notes: [], journals: [], wiki: [] }, 'stretch', TODAY)
  assert.deepEqual([hit.id, hit.date], ['gone@2026-12-05', '2026-12-05'])
})

test('반복 일정은 가까운 다음 회차 하나로 찾는다', () => {
  const todos = [{ id: 'w', text: '운동', done: false, kind: 'event', date: '2026-12-01', every: 'week' }]
  assert.deepEqual(searchRecords({ ...records, todos }, '운동', TODAY).map(h => [h.id, h.date]), [['w@2026-12-29', '2026-12-29']])
})

test('일정의 하위 항목에서도 찾는다', () => {
  const todos = [{ id: 'jobs', text: '공고', done: false, kind: 'event', date: TODAY, items: ['빛달', '비누커머스'] }]
  const [hit] = searchRecords({ ...records, todos }, '비누', TODAY)
  assert.equal(hit.id, 'jobs')
  assert.match(hit.snippet, /비누커머스/)
})
