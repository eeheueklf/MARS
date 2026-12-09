// 대화 기록 걸러내기·구간 묶기 시험 — `npm test` (Node 22.18+ 는 .ts 를 바로 읽는다)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { humanText, collectActivity, buildSegments, projectLabel } from '../src/main/claudeActivity.ts'

const at = (h, m, day = 9) => new Date(2026, 11, day, h, m).getTime()
const iso = (t) => new Date(t).toISOString()
const user = (content, extra = {}) => ({ type: 'user', message: { role: 'user', content }, ...extra })

test('사람이 친 글만 남긴다', () => {
  assert.equal(humanText(user('토큰 태그 고쳐줘', { promptSource: 'typed', origin: { kind: 'human' } })), '토큰 태그 고쳐줘')
  assert.equal(humanText(user([{ type: 'image' }, { type: 'text', text: '[Image #1] 이걸로 교체' }])), '[Image #1] 이걸로 교체')
  // 도구 결과, 메타, 곁가지(서브에이전트), 요약 이어 하기
  assert.equal(humanText(user([{ type: 'tool_result', content: 'ok' }])), null)
  assert.equal(humanText(user('x', { isMeta: true })), null)
  assert.equal(humanText(user('x', { isSidechain: true })), null)
  assert.equal(humanText(user('This session is being continued from a previous conversation')), null)
  // 슬래시 명령 기록·출력, 알림, 중단 표시
  assert.equal(humanText(user('<command-name>/model</command-name>')), null)
  assert.equal(humanText(user('<local-command-stdout>Set model</local-command-stdout>')), null)
  assert.equal(humanText(user('<task-notification> <task-id>a</task-id>', { origin: { kind: 'task-notification' }, promptSource: 'system' })), null)
  assert.equal(humanText(user([{ type: 'text', text: '[Request interrupted by user]' }])), null)
  // claude -p 로 돌린 프로그램 (채팅 제목 짓기 등)
  assert.equal(humanText(user('Name this chat from the user\'s first request.', { entrypoint: 'sdk-cli' })), null)
})

test('다른 도구가 덧붙인 문단은 떼고 사람 글만', () => {
  assert.equal(humanText(user('<system-reminder>\nfoo\n</system-reminder>\n일정 기능 넣어줘')), '일정 기능 넣어줘')
  assert.equal(humanText(user('[Orca: if you asked your owner a question, put it on an item.]\n\n저장소 구조 알려줘')), '저장소 구조 알려줘')
  // Orca 가 사람 없이 보낸 차례
  assert.equal(humanText(user('[Orca: Item 27 is In progress]\n──── From: X ────\nSubject: hi\n\n[Agent mail. Status never wakes]')), null)
  assert.equal(humanText(user('[Orca: your other chats]\n\nLook around.\n\nFor each suggestion run `orca bot suggest --title`')), null)
  assert.equal(humanText(user('You are working inside Orca, a multi-agent IDE. You are a dispatched worker.')), null)
  assert.equal(humanText(user('──── From: ORCA_SESSION_ID:1 ────\nSubject: done')), null)
})

test('기록 한 줄씩 모으기 — 곁가지·오래된 줄은 버린다', () => {
  const acc = { prompts: [], replies: [] }
  collectActivity(user('a', { timestamp: iso(at(10, 0)), uuid: 'u1', cwd: ['C:', 'code', 'mars'].join(String.fromCharCode(92)) }), acc, at(0, 0))
  collectActivity({ type: 'assistant', timestamp: iso(at(10, 5)) }, acc, at(0, 0))
  collectActivity({ type: 'assistant', timestamp: iso(at(10, 6)), isSidechain: true }, acc, at(0, 0))
  collectActivity(user('old', { timestamp: iso(at(10, 0, 1)) }), acc, at(0, 0))
  assert.deepEqual(acc.prompts.map(p => p.text), ['a'])
  assert.deepEqual(acc.replies, [at(10, 5)])
  assert.equal(projectLabel('C--code-mars', acc.cwd), 'mars')
  assert.equal(projectLabel('C--Users-me-code-mars'), 'mars')
})

const proj = (prompts, replies) => ({
  folder: 'C--code-mars', label: 'mars',
  prompts: prompts.map(([t, text], i) => ({ key: `k${i}`, t, text })),
  replies,
})
const LATER = at(23, 0)

test('45분 안에 이어지면 한 구간, 끝은 마지막 응답', () => {
  const segs = buildSegments(proj(
    [[at(10, 0), '시작'], [at(10, 40), '이어서']],
    [at(10, 5), at(11, 10)],
  ), LATER)
  assert.equal(segs.length, 1)
  assert.deepEqual([segs[0].date, segs[0].start, segs[0].end], ['2026-12-09', '10:00', '11:10'])
  assert.deepEqual(segs[0].prompts, ['시작', '이어서'])
})

test('45분 넘게 떨어지면 나누고, 사람 글 없이 늦게 온 응답은 버린다', () => {
  const segs = buildSegments(proj(
    [[at(10, 0), 'a'], [at(13, 0), 'b']],
    [at(10, 20), at(11, 30), at(13, 30)],   // 11:30 응답은 10:20 에서 70분 뒤
  ), LATER)
  assert.deepEqual(segs.map(s => `${s.start}-${s.end}`), ['10:00-10:20', '13:00-13:30'])
})

test('5분 안 되는 구간은 버린다', () => {
  assert.equal(buildSegments(proj([[at(10, 0), 'a']], [at(10, 3)]), LATER).length, 0)
})

test('같은 글이 여러 파일에 복사돼 있어도 한 번만', () => {
  const p = proj([[at(10, 0), 'a'], [at(10, 0), 'a']], [at(10, 30)])
  p.prompts[1].key = p.prompts[0].key
  assert.deepEqual(buildSegments(p, LATER)[0].prompts, ['a'])
})

test('날짜가 바뀌면 나눈다', () => {
  const segs = buildSegments(proj([[at(23, 30, 8), 'a']], [at(23, 50, 8), at(0, 10, 9), at(0, 40, 9)]), LATER)
  assert.deepEqual(segs.map(s => `${s.date} ${s.start}-${s.end}`), ['2026-12-08 23:30-23:50', '2026-12-09 00:10-00:40'])
})

test('아직 진행 중인 구간(마지막 활동에서 45분이 안 지남)은 내지 않는다', () => {
  assert.equal(buildSegments(proj([[at(10, 0), 'a']], [at(10, 30)]), at(11, 0)).length, 0)
  assert.equal(buildSegments(proj([[at(10, 0), 'a']], [at(10, 30)]), at(11, 15)).length, 1)
})
