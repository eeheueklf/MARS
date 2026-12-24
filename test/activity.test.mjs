// 코딩 작업 제안 도우미 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groupParts, nextAfter, sortProposals, stepProposal } from '../src/renderer/src/types/activity.ts'

const proposal = { id: 'p', date: '2026-12-09', start: '14:00', end: '16:00', name: '플래너 색 설정 추가', project: 'mars', parts: [{ name: '플래너 색 설정 추가', project: 'mars' }] }

test('제안의 이름들을 프로젝트별로 묶는다 — 처음 나온 순', () => {
  const url = 'https://github.com/me/mars/pull/1'
  const parts = [['a', 'mars'], ['히리로그', '히리로그'], ['b', 'mars', { url }], ['c', 'blog']].map(([name, project, extra]) => ({ name, project, ...extra }))
  assert.deepEqual(groupParts(parts), [
    { project: 'mars', works: [{ name: 'a' }, { name: 'b', url }] }, { project: '히리로그', works: [{ name: '히리로그' }] }, { project: 'blog', works: [{ name: 'c' }] },
  ])
  assert.deepEqual(groupParts([]), [])
})

test('이전·다음 제안 — 시간순으로, 끝에서는 없고, 보는 제안이 없으면 이전은 가장 최근 것', () => {
  const p = (id, date, start) => ({ ...proposal, id, date, start })
  const sorted = sortProposals([p('c', '2026-12-10', '09:00'), p('a', '2026-12-09', '10:00'), p('b', '2026-12-09', '14:00')])
  assert.deepEqual(sorted.map(x => x.id), ['a', 'b', 'c'])
  assert.equal(stepProposal(sorted, 'b', -1)?.id, 'a')
  assert.equal(stepProposal(sorted, 'b', 1)?.id, 'c')
  assert.equal(stepProposal(sorted, 'a', -1), undefined)
  assert.equal(stepProposal(sorted, 'c', 1), undefined)
  assert.equal(stepProposal(sorted, undefined, -1)?.id, 'c')
  assert.equal(stepProposal(sorted, undefined, 1)?.id, 'a')
  assert.equal(stepProposal([], undefined, -1), undefined)
})

test('처리한 뒤 열 제안 — 바로 다음 것, 없으면 바로 앞 것, 남은 게 없으면 없다', () => {
  const p = (id, date, start) => ({ ...proposal, id, date, start })
  const sorted = [p('a', '2026-12-09', '10:00'), p('b', '2026-12-10', '09:00'), p('c', '2026-12-10', '14:00'), p('d', '2026-12-11', '09:00')]
  assert.equal(nextAfter(sorted, ['b'])?.id, 'c')
  assert.equal(nextAfter(sorted, ['d'])?.id, 'c')
  assert.equal(nextAfter(sorted, ['b', 'c'])?.id, 'd')  // 한 날의 제안 모두
  assert.equal(nextAfter(sorted.slice(0, 3), ['b', 'c'])?.id, 'a')
  assert.equal(nextAfter([sorted[0]], ['a']), undefined)
})
