// 제안과 같은 일인 할 일 찾기 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchTodo, groupParts, sortProposals, stepProposal } from '../src/renderer/src/types/activity.ts'

const proposal = { id: 'p', date: '2026-12-09', start: '14:00', end: '16:00', name: '플래너 색 설정 추가', project: 'mars', parts: [{ name: '플래너 색 설정 추가', project: 'mars' }] }
const todo = (id, text, extra = {}) => ({ id, text, done: false, date: '2026-12-09', ...extra })
const match = todos => matchTodo(proposal, todos)?.id

test('시간이 없는 할 일은 이름이 겹치면 — 띄어쓰기·조사·대소문자는 무시', () => {
  assert.equal(match([todo('a', '장보기'), todo('b', '색 설정')]), 'b')
  assert.equal(match([todo('a', '플래너에 색설정 넣기')]), 'a')
  assert.equal(match([todo('a', 'MARS 릴리즈')]), 'a')          // 프로젝트 이름
  assert.equal(match([todo('a', '영어 공부 설정')]), undefined)  // 한 쌍만 겹치면 우연
  assert.equal(match([todo('a', '설정')]), undefined)
  assert.equal(match([]), undefined)
})

test('제안의 이름들을 프로젝트별로 묶는다 — 처음 나온 순', () => {
  const parts = [['a', 'mars'], ['히리로그', '히리로그'], ['b', 'mars'], ['c', 'blog']].map(([name, project]) => ({ name, project }))
  assert.deepEqual(groupParts(parts), [
    { project: 'mars', names: ['a', 'b'] }, { project: '히리로그', names: ['히리로그'] }, { project: 'blog', names: ['c'] },
  ])
  assert.deepEqual(groupParts([]), [])
})

test('이름이 여럿인 제안은 이름마다 따로 본다 — 여러 이름에 조금씩 걸친 할 일은 같은 일이 아니다', () => {
  const names = [
    'main 동일 브랜치 삭제', 'planner.ts 활동 이름 편집', 'ACTIVITY_DAYS 설정 옵션', 'Git commit and push', 'read-only-view-mode',
    '어패류 판매 영수증 이미지 복사', '/about에 있는 내용을 이제 Bot: 이력서 작성', 'im not ai같은 경우 github레포지토리 공개 후 따로 서비스…',
    '개발/프론트엔드/백엔드 관련 트렌드 살펴보고싶은데, 그걸 더 쉽게가져오…', 'detect-claude-format-changes', 'todos.json 손상 시 복구 동작',
  ]
  const many = { ...proposal, project: 'mars, blog', parts: names.map(name => ({ name, project: 'mars' })) }
  assert.equal(matchTodo(many, [todo('a', '넥슨 ai engineer 이력서 제출')]), undefined)
  assert.equal(matchTodo(many, [todo('a', '넥슨 ai engineer 이력서 제출'), todo('b', 'todos.json 복구')])?.id, 'b')
})

test('시간을 잡아 둔 할 일은 제안의 절반 넘게 겹치면 — 이름만 맞는 것보다 먼저', () => {
  assert.equal(match([todo('a', '회의 준비', { start: '14:30', end: '16:30' })]), 'a')
  assert.equal(match([todo('a', '회의 준비', { start: '15:30', end: '17:00' })]), undefined)  // 30분만 겹침
  assert.equal(match([todo('n', '색 설정'), todo('t', '코딩', { start: '14:00', end: '16:00' })]), 't')
  // 더 많이 겹치는 쪽
  assert.equal(match([todo('a', 'x', { start: '13:00', end: '15:10' }), todo('b', 'y', { start: '14:00', end: '15:50' })]), 'b')
  // 시간이 안 맞는 블록은 이름이 같아도 아니다 (다른 때 하기로 한 일)
  assert.equal(match([todo('a', '색 설정', { start: '09:00', end: '10:00' })]), undefined)
})

test('다른 날, 끝낸 것, 일정, 매일 반복, 하위 할 일을 가진 것은 보지 않는다', () => {
  assert.equal(match([todo('a', '색 설정', { date: '2026-12-08' })]), undefined)
  assert.equal(match([todo('a', '색 설정', { done: true })]), undefined)
  assert.equal(match([todo('a', '색 설정', { kind: 'event' })]), undefined)
  assert.equal(match([{ id: 'a', text: '색 설정', done: false, repeat: 'daily' }]), undefined)
  // 하위 할 일은 그 자체로 맞춘다
  assert.equal(match([todo('a', '색 설정'), todo('c', '색 설정 화면', { parentId: 'a' })]), 'c')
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
