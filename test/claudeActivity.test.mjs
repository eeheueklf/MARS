// 대화 기록 걸러내기·구간 묶기 시험 — `npm test` (Node 22.18+ 는 .ts 를 바로 읽는다)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  humanText, collectActivity, buildSegments, mergeSegments, openSegments, projectLabel, liveActivity,
  sessionInfo, sharedTitles, promptName, partName, segmentNames, joinNames, cleanName, orcaBotFile, orcaBotName,
  repeatedPrompts, REPEAT_MIN_CHARS,
} from '../src/main/claudeActivity.ts'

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

test('20분 안에 이어지면 한 구간, 끝은 마지막 응답', () => {
  const segs = buildSegments(proj(
    [[at(10, 0), '시작'], [at(10, 20), '이어서']],
    [at(10, 5), at(10, 35)],
  ), LATER)
  assert.equal(segs.length, 1)
  assert.deepEqual([segs[0].date, segs[0].start, segs[0].end], ['2026-12-09', '10:00', '10:35'])
  assert.deepEqual(segs[0].parts.map(x => x.prompts), [['시작', '이어서']])
})

test('20분 넘게 떨어지면 나누고, 사람 글 없이 늦게 온 응답은 버린다', () => {
  const segs = buildSegments(proj(
    [[at(10, 0), 'a'], [at(13, 0), 'b']],
    [at(10, 15), at(11, 30), at(13, 15)],   // 11:30 응답은 10:15 에서 75분 뒤
  ), LATER)
  assert.deepEqual(segs.map(s => `${s.start}-${s.end}`), ['10:00-10:15', '13:00-13:15'])
})

test('5분 안 되는 구간은 버린다', () => {
  assert.equal(buildSegments(proj([[at(10, 0), 'a']], [at(10, 3)]), LATER).length, 0)
})

test('같은 글이 여러 파일에 복사돼 있어도 한 번만', () => {
  const p = proj([[at(10, 0), 'a'], [at(10, 0), 'a']], [at(10, 15)])
  p.prompts[1].key = p.prompts[0].key
  assert.deepEqual(buildSegments(p, LATER)[0].parts[0].prompts, ['a'])
})

test('날짜가 바뀌면 나눈다', () => {
  const segs = buildSegments(proj([[at(23, 30, 8), 'a']], [at(23, 50, 8), at(0, 10, 9), at(0, 30, 9)]), LATER)
  assert.deepEqual(segs.map(s => `${s.date} ${s.start}-${s.end}`), ['2026-12-08 23:30-23:50', '2026-12-09 00:10-00:30'])
})

test('아직 진행 중인 구간(마지막 활동에서 20분이 안 지남)은 내지 않는다', () => {
  assert.equal(buildSegments(proj([[at(10, 0), 'a']], [at(10, 15)]), at(10, 30)).length, 0)
  assert.equal(buildSegments(proj([[at(10, 0), 'a']], [at(10, 15)]), at(10, 40)).length, 1)
})

// 프로젝트별 구간을 직접 만든다 (mergeSegments 입력) — 응답은 20분마다 이어진다
const seg = (folder, label, from, to, prompts = [label]) => {
  const [s, e] = [at(...from), at(...to)]
  return buildSegments({ folder, label, prompts: prompts.map((text, i) => ({ key: folder + i, t: s + i, text })), replies: Array.from({ length: Math.floor((e - s) / 1200000) }, (_, i) => s + (i + 1) * 1200000).concat(e) }, LATER)[0]
}

test('다른 프로젝트 구간이 겹치거나 맞닿으면 한 제안으로', () => {
  const merged = mergeSegments([
    seg('A', 'mars', [10, 0], [11, 0], ['a1', 'a2', 'a3']),
    seg('B', 'bot-5', [10, 30], [11, 30], ['b1', 'b2']),
    seg('C', 'resume', [11, 30], [12, 0], ['c1']),   // B 끝에 맞닿음
    seg('D', 'mars', [14, 0], [14, 30]),             // 떨어져 있음
  ])
  assert.equal(merged.length, 2)
  assert.deepEqual([merged[0].start, merged[0].end, merged[0].label], ['10:00', '12:00', 'mars, bot-5, resume'])
  assert.equal(merged[0].id, 'A@' + at(10, 0) + '+B@' + at(10, 30) + '+C@' + at(11, 30))
  // 세션들은 먼저 시작한 프로젝트의 것부터 모두
  assert.deepEqual(merged[0].parts.map(x => [x.label, x.prompts]), [['mars', ['a1', 'a2', 'a3']], ['bot-5', ['b1', 'b2']], ['resume', ['c1']]])
  assert.deepEqual([merged[1].start, merged[1].end, merged[1].label], ['14:00', '14:30', 'mars'])
})

test('날짜가 다르면 합치지 않고, 긴 프로젝트 이름 줄은 줄인다', () => {
  const cross = mergeSegments([seg('A', 'a', [23, 0, 8], [23, 59, 8]), seg('B', 'b', [0, 0, 9], [0, 30, 9])])
  assert.equal(cross.length, 2)
  const many = mergeSegments(['alpha-project', 'beta-project', 'gamma-project', 'delta-project'].map((l, i) => seg(l, l, [10, i], [11, 0])))
  assert.equal(many.length, 1)
  assert.ok(many[0].label.length <= 40 && many[0].label.endsWith('…'))
})

test('지금 작업 중 — 마지막 활동에서 20분이 안 지났으면, 시작은 그 덩어리의 처음', () => {
  const p = proj([[at(10, 0), 'a'], [at(10, 20), 'b']], [at(10, 5), at(10, 40)])
  assert.deepEqual(liveActivity([p], at(10, 45)), { project: 'mars', date: '2026-12-09', start: '10:00', startMs: at(10, 0) })
  assert.equal(liveActivity([p], at(10, 59)).start, '10:00')  // 19분 지남
  // 20분이 지나면 작업 중에서 빠지고 바로 제안 대상이 된다 — 둘 다 아닌 때가 없다
  assert.equal(liveActivity([p], at(11, 0)), null)
  assert.equal(buildSegments(p, at(11, 0)).length, 1)
  // 막 시작해 5분이 안 됐어도 뜬다. 진행 중인 구간은 제안으로는 아직 안 나온다
  const fresh = proj([[at(10, 0), 'a']], [])
  assert.equal(liveActivity([fresh], at(10, 1)).start, '10:00')
  assert.equal(buildSegments(p, at(10, 45)).length, 0)
})

test('지금 작업 중 — 앞서 끝난 덩어리는 빼고, 여러 프로젝트면 가장 이른 시작과 글을 가장 많이 보낸 이름 하나', () => {
  const a = proj([[at(8, 0), '아침'], [at(10, 0), '다시']], [at(8, 20), at(10, 20)])
  const b = { ...proj([[at(10, 10), 'x']], [at(10, 18)]), folder: 'C--code-orca', label: 'orca' }
  const idle = { ...proj([[at(7, 0), 'y']], [at(7, 30)]), folder: 'C--code-old', label: 'old' }
  // 글 수가 같으면 먼저 시작한 mars
  assert.deepEqual(liveActivity([b, a, idle], at(10, 25)), { project: 'mars', date: '2026-12-09', start: '10:00', startMs: at(10, 0) })
  // orca 에서 글을 더 많이 보내면 orca — 시작은 여전히 가장 이른 10:00
  const busy = { ...proj([[at(10, 10), 'x'], [at(10, 12), 'y']], [at(10, 18)]), folder: 'C--code-orca', label: 'orca' }
  assert.deepEqual(liveActivity([busy, a], at(10, 25)), { project: 'orca', date: '2026-12-09', start: '10:00', startMs: at(10, 0) })
  assert.equal(liveActivity([], at(10, 0)), null)
})

// ── 제안 이름 ──

const fileOf = (lines) => {
  const acc = { prompts: [], replies: [] }
  for (const o of lines) collectActivity(o, acc, 0)
  return acc
}

test('세션 제목 줄 — 여러 개면 마지막 것, 모양이 다른 줄은 건너뛴다', () => {
  const acc = fileOf([
    { type: 'ai-title', aiTitle: '처음 붙은 제목', sessionId: 's' },
    { type: 'custom-title', customTitle: '첫 이름', sessionId: 's' },
    { type: 'ai-title', aiTitle: '  나중에\n붙은 제목 ', sessionId: 's' },
    { type: 'custom-title', customTitle: '고친 이름', sessionId: 's', uuid: 'u', timestamp: iso(at(10, 0)) },
    // 모르는 모양 — 값이 글이 아니거나 비었거나, 이름이 다른 칸에 있거나, 모르는 종류
    { type: 'custom-title', customTitle: 42 },
    { type: 'custom-title', customTitle: '   ' },
    { type: 'custom-title', title: '다른 칸' },
    { type: 'ai-title', aiTitle: { text: 'x' } },
    { type: 'ai-title' },
    { type: 'summary', summary: '옛 형식 요약' },
    { type: 'pr-title', prTitle: '모르는 종류' },
    null, 'text', 7, [],
  ])
  assert.deepEqual(sessionInfo(acc), { customTitle: '고친 이름', aiTitle: '나중에 붙은 제목', cwd: undefined })
  assert.deepEqual(acc.prompts, [])
})

test('에이전트 이름 줄은 읽지 않고, 여러 세션에 되풀이되는 /rename 제목은 뺀다', () => {
  // 에이전트 이름만 있으면 제목이 없다
  assert.deepEqual(sessionInfo(fileOf([{ type: 'agent-name', agentName: 'Home', sessionId: 's' }])), { customTitle: undefined, aiTitle: undefined, cwd: undefined })
  // 세션을 띄운 도구가 붙인 이름은 여러 세션에 똑같이 붙는다
  const files = [
    fileOf([{ type: 'custom-title', customTitle: 'Home', sessionId: 'a' }, { type: 'ai-title', aiTitle: '달력 스크롤 고치기', sessionId: 'a' }]),
    fileOf([{ type: 'custom-title', customTitle: 'Home', sessionId: 'b' }, { type: 'custom-title', customTitle: 'Home', sessionId: 'b' }]),
    fileOf([{ type: 'custom-title', customTitle: '배포 점검', sessionId: 'c' }, { type: 'custom-title', customTitle: '배포 점검', sessionId: 'c' }]),
    fileOf([]),
  ]
  const shared = sharedTitles(files)
  assert.deepEqual([...shared], ['Home'])
  assert.deepEqual(files.map(f => sessionInfo(f, shared).customTitle), [undefined, undefined, '배포 점검', undefined])
  assert.equal(sessionInfo(files[0], shared).aiTitle, '달력 스크롤 고치기')
})

test('사람이 친 글을 이름으로 — 말끝을 떼고, 짧거나 뜻 없는 글은 건너뛴다', () => {
  assert.equal(promptName('로그인 버그 수정해줘'), '로그인 버그 수정')
  assert.equal(promptName('토큰 태그 고쳐줘.'), '토큰 태그 고쳐')
  assert.equal(promptName('README 좀 정리해 주세요!!'), 'README 좀 정리')
  assert.equal(promptName('배포 스크립트 확인 부탁드립니다'), '배포 스크립트 확인')
  assert.equal(promptName('[Image #1] 이 화면처럼 바꿔줘'), '이 화면처럼 바꿔')
  assert.equal(promptName('Please fix the login bug. Then run the tests.'), 'fix the login bug')
  assert.equal(promptName('Can you add dark mode, please?'), 'add dark mode')
  // 마크다운 링크는 글자만, 큰따옴표는 뗀다 (주소가 잘려 닫는 괄호가 없어도)
  assert.equal(promptName('/about 내용을 [Bot: 이력서 작성](bot:f36a1) 에게 넘겨줘'), '/about 내용을 Bot: 이력서 작성 에게 넘겨')
  assert.equal(promptName('[이력서 봇](bot:f36'), '이력서 봇')
  assert.equal(promptName('"한 일 제안"을 켜면 어떻게 돼?'), '한 일 제안을 켜면 어떻게 돼')
  for (const t of ['ㅇㅇ', '응', '네', 'ok', 'OK!', '계속', '계속해줘', 'go on', 'yes', '?', '', '해줘', 'ㄱㄱ', '좋아 좋아']) {
    assert.equal(promptName(t), null, t)
  }
  const long = promptName('가'.repeat(100))
  assert.equal(long.length, 40)
  assert.ok(long.endsWith('…'))
  assert.equal(cleanName('  두  줄\n이름 '), '두 줄 이름')
})

const part = (extra) => ({ label: 'mars', prompts: [], startMs: 1, endMs: 2, ...extra })

test('세션 하나의 이름 고르는 순서 — /rename 제목 → 자동 제목 → 커밋 제목 → 처음 친 글 → 프로젝트 이름', () => {
  const all = { customTitle: '직접 붙인 이름', aiTitle: '자동 제목', prompts: ['ㅇㅇ', '달력 버그 고쳐줘', '테스트도 돌려줘'] }
  assert.equal(partName(part(all), '커밋 제목'), '직접 붙인 이름')
  assert.equal(partName(part({ ...all, customTitle: undefined }), '커밋 제목'), '자동 제목')
  assert.equal(partName(part({ prompts: all.prompts }), '커밋 제목'), '커밋 제목')
  assert.equal(partName(part({ prompts: all.prompts }), null), '달력 버그 고쳐')
  assert.equal(partName(part({ prompts: all.prompts })), '달력 버그 고쳐')
  assert.equal(partName(part({ prompts: ['ㅇㅇ', '계속'] }), '  '), 'mars')
  assert.equal(partName(part({})), 'mars')
  // 긴 제목은 40자 안으로
  assert.equal(partName(part({ aiTitle: 'x'.repeat(60) })).length, 40)
})

test('Orca 봇과 나눈 대화는 처음 친 글 대신 봇 이름으로 부른다', () => {
  const bot = extra => part({ label: '히리로그', bot: true, prompts: ['수정안 보여줘', '이거 저장해줘'], ...extra })
  assert.equal(partName(bot()), '히리로그')
  // 붙은 제목이 있으면 그것을 쓴다 (예약 실행 등)
  assert.equal(partName(bot({ customTitle: '웹배너 교체 run 3' })), '웹배너 교체 run 3')
  assert.equal(partName(bot({ aiTitle: '블로그 글 정리' })), '블로그 글 정리')
  // 같은 봇의 세션 여럿은 한 이름으로 — 글 수는 더한다
  const seg = { label: '히리로그', parts: [bot(), bot({ prompts: ['다음'] }), part({ aiTitle: '달력 고치기' })] }
  assert.deepEqual(segmentNames(seg), [{ name: '히리로그', project: '히리로그', prompts: 3 }, { name: '달력 고치기', project: 'mars', prompts: 0 }])

  // 봇의 작업 폴더만 — 그 아래 폴더나 다른 곳은 아니다
  assert.equal(orcaBotFile('C:\\Users\\me\\.orca\\bots\\bot-20'), 'C:\\Users\\me\\.orca\\bots\\bot-20/bot.json')
  assert.equal(orcaBotFile('/home/me/.orca/bots/bot-3/'), '/home/me/.orca/bots/bot-3/bot.json')
  assert.equal(orcaBotFile('/home/me/.orca/bots/bot-3/drafts'), null)
  assert.equal(orcaBotFile('/home/me/code/bots/bot-3'), null)
  assert.equal(orcaBotFile(undefined), null)
  assert.equal(orcaBotName('{ "id": "x", "name": " 히리로그 " }'), '히리로그')
  for (const bad of ['{ "name": "" }', '{ "name": 3 }', '{}', 'null', '깨진 파일']) assert.equal(orcaBotName(bad), null, bad)
})

test('한 구간에 세션이 여럿이면 세션마다 이름을 낸다 — 글을 먼저 보낸 세션부터', () => {
  const p = {
    folder: 'C--code-mars', label: 'mars',
    prompts: [
      { key: 'a', t: at(10, 0), text: '시작', session: 's1' },
      { key: 'b', t: at(10, 10), text: '플래너 옮기기 계획 세워줘', session: 's2' },
      { key: 'c', t: at(10, 15), text: '이어서', session: 's1' },
      { key: 'd', t: at(15, 0), text: '오후 작업 정리해줘', session: 's3' },
    ],
    replies: [at(10, 20), at(15, 15)],
    sessions: {
      s1: { aiTitle: '첫 세션 제목', cwd: '/code/mars' },
      s2: { cwd: '/code/mars-wt' },
      s3: { cwd: '/code/mars' },
      s4: { customTitle: '이 구간에 글이 없는 세션' },
    },
  }
  const [morning, afternoon] = buildSegments(p, LATER)
  assert.deepEqual(morning.parts.map(x => [x.aiTitle, x.cwd, x.prompts, x.startMs, x.endMs]), [
    ['첫 세션 제목', '/code/mars', ['시작', '이어서'], at(10, 0), at(10, 20)],
    [undefined, '/code/mars-wt', ['플래너 옮기기 계획 세워줘'], at(10, 0), at(10, 20)],
  ])
  assert.deepEqual(segmentNames(morning), [
    { name: '첫 세션 제목', project: 'mars', prompts: 2 }, { name: '플래너 옮기기 계획 세워', project: 'mars', prompts: 1 },
  ])
  // 커밋 제목은 제목이 없는 세션에만 쓰인다
  assert.deepEqual(segmentNames(morning, () => '커밋 제목').map(n => n.name), ['첫 세션 제목', '커밋 제목'])
  assert.deepEqual(segmentNames(afternoon), [{ name: '오후 작업 정리', project: 'mars', prompts: 1 }])
  // 세션 정보가 없는 예전 모양도 그대로 돈다
  const plain = buildSegments(proj([[at(10, 0), '달력 고쳐줘']], [at(10, 15)]), LATER)[0]
  assert.deepEqual(segmentNames(plain), [{ name: '달력 고쳐', project: 'mars', prompts: 1 }])
})

const more = (name, rest) => `${name} 외 ${rest}건`

test('한 구간에 세션이 여럿이면 모든 세션의 이름을 낸다 — 같은 이름은 한 번만, 제목은 대표 이름과 나머지 수', () => {
  const prompt = (session, h, m, text = 'ㅇㅇ') => ({ key: session, t: at(h, m), text, session })
  const [seg] = buildSegments({
    folder: 'A', label: 'mars',
    prompts: [prompt('a', 12, 0), prompt('b', 12, 15), prompt('c', 12, 30, 'PR 81 merge 했어'), prompt('d', 12, 45), prompt('e', 13, 0)],
    replies: [at(13, 20)],
    sessions: {
      a: { aiTitle: 'planner-to-calendar-migration' },
      b: { customTitle: '배포 점검' },
      c: {},
      d: {},                                          // 제목도 쓸 만한 글도 없다 — 프로젝트 이름
      e: { aiTitle: 'planner-to-calendar-migration' },  // 이어 한 세션 — 같은 제목
    },
  }, LATER)
  assert.deepEqual([seg.start, seg.end], ['12:00', '13:20'])
  const names = segmentNames(seg)
  assert.deepEqual(names, [
    { name: 'planner-to-calendar-migration', project: 'mars', prompts: 2 },  // 이어 한 세션의 글까지
    { name: '배포 점검', project: 'mars', prompts: 1 },
    { name: 'PR 81 merge 했어', project: 'mars', prompts: 1 },
    { name: 'mars', project: 'mars', prompts: 1 },
  ])
  // 이름이 셋 이상이면 글을 가장 많이 보낸 일 하나와 나머지 수 (같으면 먼저 나온 것)
  assert.equal(joinNames(names, more), 'planner-to-calendar-migration 외 3건')
  assert.equal(joinNames([names[1], { ...names[2], prompts: 5 }, names[3]], more), 'PR 81 merge 했어 외 2건')
  // 둘까지는 그대로 이어 붙인다
  assert.equal(joinNames(names.slice(0, 2), more), 'planner-to-calendar-migration · 배포 점검')
  assert.equal(joinNames(names.slice(0, 1), more), 'planner-to-calendar-migration')
})

test('겹친 프로젝트 구간도 따로 내고, 확정·무시한 구간은 다시 내지 않는다', () => {
  const proj = (folder, times) => ({
    folder, label: folder, replies: [],
    prompts: times.map((t, i) => ({ key: folder + i, t, text: '작업 ' + i })),
  })
  const A = proj('A', [at(10, 0), at(10, 20), at(10, 40), at(11, 0)])
  const B = proj('B', [at(10, 40), at(10, 55), at(11, 10), at(11, 25), at(11, 40), at(11, 55), at(12, 0)])
  // 11:30 — A 는 끝났고 B 는 아직 진행 중이라 A 만 뜬다
  const early = openSegments([A, B], at(11, 30), {})
  assert.deepEqual(early.map(s => [s.start, s.end]), [['10:00', '11:00']])
  // 둘 다 끝나면 겹쳐도 따로 — 합쳐 보이는 것은 주 보기가 한다
  const both = openSegments([A, B], at(13, 0), {})
  assert.deepEqual(both.map(s => [s.id, s.start, s.end]), [['A@' + at(10, 0), '10:00', '11:00'], ['B@' + at(10, 40), '10:40', '12:00']])
  // A 를 확정한 뒤에는 B 만 뜬다 — A 의 시간을 다시 제안하지 않는다
  const later = openSegments([A, B], at(13, 0), { [early[0].id]: 'accepted' })
  assert.deepEqual(later.map(s => [s.id, s.start, s.end]), [['B@' + at(10, 40), '10:40', '12:00']])
})

test('한 프로젝트의 세션들은 작업마다 나눈다 — 첫 글부터 그 세션의 마지막 응답까지', () => {
  const say = (session, h, m) => ({ key: session + h + m, t: at(h, m), text: '글', session })
  const p = {
    folder: 'A', label: 'mars',
    prompts: [say('a', 10, 0), say('b', 10, 15), say('c', 10, 32), say('a', 10, 30), say('b', 10, 45)],
    replies: [at(10, 14), at(10, 29), at(10, 34), at(10, 40), at(11, 0)],
    sessions: {
      // b 의 10:14 응답은 b 의 첫 글보다 앞이다 (앞 대화를 복사해 둔 것)
      a: { aiTitle: '달력', replies: [at(10, 14), at(10, 40)] },
      b: { aiTitle: '검색', replies: [at(10, 14), at(10, 29), at(11, 0)] },
      c: { aiTitle: '질문', replies: [at(10, 34)] },  // 5분이 안 된다
    },
  }
  const show = segs => segs.map(s => [s.id, s.start, s.end, s.parts.map(x => x.aiTitle)])
  const tasks = openSegments([p], LATER, {})
  assert.deepEqual(show(tasks), [
    ['A#@' + at(10, 0), '10:00', '10:40', ['달력', '질문']],
    ['A#@' + at(10, 15), '10:15', '11:00', ['검색']],
  ])
  // 하나를 처리해도 나머지는 남는다 — 첫 작업의 id 는 덩어리의 것과 다르다
  assert.deepEqual(openSegments([p], LATER, { [tasks[0].id]: 'accepted' }).map(s => s.id), [tasks[1].id])
  // 예전에 덩어리째 확정·무시한 것은 작업으로 나뉘어 되살아나지 않는다
  assert.deepEqual(openSegments([p], LATER, { ['A@' + at(10, 0)]: 'dismissed' }), [])
  // 제대로 된 작업이 하나뿐이면 나누지 않는다
  const one = { ...p, prompts: p.prompts.filter(x => x.session !== 'b') }
  assert.deepEqual(show(openSegments([one], LATER, {})), [['A@' + at(10, 0), '10:00', '11:00', ['달력', '질문']]])
})

test('되풀이되는 지시문 — 길고, 서로 다른 날에 똑같이 나온 글만', () => {
  const routine = '매일 아침 채용공고 브리핑 자동 실행입니다. '.repeat(5)  // 100자 넘음
  const other = '오늘 할 일: 로그인 버그를 고치고 테스트를 붙인다. '.repeat(4)
  assert.ok(routine.length >= REPEAT_MIN_CHARS && other.length >= REPEAT_MIN_CHARS)
  const proj = (folder, prompts) => ({ folder, label: folder, replies: [], prompts: prompts.map(([t, text], i) => ({ key: folder + i, t, text })) })
  const found = repeatedPrompts([
    proj('A', [[at(10, 0, 8), routine], [at(9, 0, 8), 'commit, push'], [at(9, 0, 9), 'commit, push']]),  // 짧은 글은 되풀이돼도 사람 글
    proj('B', [[at(10, 0, 9), routine]]),                                                                 // 다른 프로젝트에서 다음 날 — 되풀이
    proj('C', [[at(14, 0, 9), other], [at(16, 0, 9), other]]),                                            // 같은 날 두 번 — 되풀이 아님
  ])
  assert.deepEqual([...found], [routine])
  // 한 글자라도 다르면 다른 글
  assert.equal(repeatedPrompts([proj('A', [[at(10, 0, 8), routine], [at(10, 0, 9), routine + '!']])]).size, 0)
})

test('되풀이되는 지시문으로만 이어진 구간은 제안하지 않고, 사람이 한 일은 그대로 둔다', () => {
  const routine = '매일 오전 10시 인증 신청을 정리한다. 새 신청을 읽고 표로 만든다. '.repeat(3)
  // 8일·9일 10시에 같은 지시문, 9일 14시에는 사람이 직접 — 모두 20분 뒤 응답
  const bot = {
    folder: 'BOT', label: 'bot',
    prompts: [
      { key: 'r8', t: at(10, 0, 8), text: routine },
      { key: 'r9', t: at(10, 0, 9), text: routine },
      { key: 'h', t: at(14, 0, 9), text: '오늘 공고 뽑아줘.' },
    ],
    replies: [at(10, 20, 8), at(10, 20, 9), at(14, 20, 9)],
  }
  const segs = openSegments([bot], LATER, {})
  assert.deepEqual(segs.map(s => [s.date, s.start, s.end]), [['2026-12-09', '14:00', '14:20']])
  // 하루만 돌았으면 아직 되풀이가 아니다 — 제안에 뜬다
  const once = { ...bot, prompts: bot.prompts.filter(x => x.key !== 'r8'), replies: bot.replies.filter(t => t !== at(10, 20, 8)) }
  assert.equal(openSegments([once], LATER, {}).length, 2)
})
