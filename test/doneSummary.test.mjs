// 프로젝트별 시간과 '한 일 복사' 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { minutesByProject } from '../src/renderer/src/calendar/model.ts'
import { doneSummary } from '../src/renderer/src/calendar/doneSummary.ts'

const block = (id, start, end, work, extra) => ({ id, text: id, done: true, date: '2026-12-21', start, end, work, ...extra })
const part = (name, project, url) => ({ name, project, ...(url && { url }) })
const pull = n => `https://github.com/me/mars/pull/${n}`
const FROM = '2026-12-20', TO = '2026-12-26'

test('프로젝트별 시간 — 확정한 코딩 작업만 많은 순으로, 겹친 시간은 나눠 한 번만', () => {
  const todos = [
    block('a', '10:00', '12:00', [part('a', 'mars')]),
    block('b', '11:00', '12:00', [part('b', 'blog')]),
    block('c', '14:00', '15:00', [part('c', 'mars'), part('d', 'mars')]),     // 같은 프로젝트의 일 둘은 한 번만
    block('e', '16:00', '17:00', [part('e', 'mars'), part('f', 'blog')]),     // 프로젝트가 둘이면 반씩
    block('손으로 적은 것', '18:00', '19:00'),
    block('g', '09:00', '10:00', [part('g', 'mars')], { date: '2026-12-27' }), // 다음 주
  ]
  assert.deepEqual(minutesByProject(todos, FROM, TO), [{ project: 'mars', minutes: 180 }, { project: 'blog', minutes: 60 }])
  assert.deepEqual(minutesByProject(todos, FROM, TO, { day: '2026-12-21', min: 11 * 60 }), [{ project: 'mars', minutes: 60 }])
  assert.deepEqual(minutesByProject([todos[4]], FROM, TO), [])
})

test('한 일 복사 — 시간이 많은 프로젝트부터, PR 링크를 달고, 나머지 끝낸 할 일은 뒤에', () => {
  const todos = [
    block('블로그 글', '09:00', '09:30', [part('처음 이름', 'blog')]),         // 일이 하나면 고친 제목을 쓴다
    block('b', '14:00', '15:00', [part('검색 추가', 'mars', pull(48)), part('알림 추가', 'mars')]),
    block('검색 추가', '10:00', '11:00', [part('검색 추가', 'mars', pull(48))]), // 같은 일은 한 번만
    { id: 't', text: '장보기', done: true, date: '2026-12-22' },
    { id: 'u', text: '못 끝낸 일', done: false, date: '2026-12-22' },
    { id: 'v', text: '회의', done: true, kind: 'event', date: '2026-12-22' },
    { id: 'w', text: '하위', done: true, date: '2026-12-22', parentId: 't' },
    { id: 'x', text: '지난주', done: true, date: '2026-12-19' },
  ]
  assert.equal(doneSummary(todos, FROM, TO, '2026년 12월 20일 – 26일', minutesByProject(todos, FROM, TO)), [
    '## 2026년 12월 20일 – 26일에 한 일',
    '',
    '### mars (2시간)',
    '',
    `- 검색 추가 ([#48](${pull(48)}))`,
    '- 알림 추가',
    '',
    '### blog (30분)',
    '',
    '- 블로그 글',
    '',
    '### 그 밖에 끝낸 할 일',
    '',
    '- 장보기',
    '',
  ].join('\n'))
})

test('한 일 복사 — 끝낸 일이 없으면 빈 글', () => {
  assert.equal(doneSummary([{ id: 'u', text: '못 끝낸 일', done: false, date: '2026-12-22' }], FROM, TO, '2026년', []), '')
})
