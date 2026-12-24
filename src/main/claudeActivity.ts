// Claude Code 대화 기록에서 "사람이 Claude 와 일한 시간 구간"을 만든다.
// 파일 읽기는 claudeUsage.ts 가 하고, 여기는 한 줄씩 넘겨받아 고르고 묶는 순수 함수만 둔다 (test/ 에서 node 로 바로 시험).

import type { LiveActivity } from '../shared/claude'

export const GAP_MS = 20 * 60_000        // 이 안에 이어지면 한 구간
export const MIN_SEGMENT_MS = 5 * 60_000 // 이보다 짧은 구간은 버린다
const PROMPT_CHARS = 300                 // 사용자 글 하나에서 남겨 두는 길이 (이름을 짓는 데 쓰는 만큼만)
export const NAME_CHARS = 40             // 제안 이름 길이

// session: 그 글이 든 세션(기록 파일) — ProjectActivity.sessions 의 키
export type Prompt = { key: string; t: number; text: string; session?: string }
// 세션에 붙은 이름과 작업 폴더 — 제안 이름을 고를 때 쓴다
export type SessionInfo = {
  customTitle?: string  // /rename 으로 붙인 제목 (마지막 것)
  aiTitle?: string      // Claude Code 가 자동으로 붙인 제목 (마지막 것)
  cwd?: string
}
// 기록 파일 하나에서 모은 것 — 사람이 보낸 글과 응답 시각, 세션 제목
export type FileActivity = SessionInfo & { prompts: Prompt[]; replies: number[] }
// 프로젝트(기록 폴더) 하나에 모인 것
export type ProjectActivity = {
  folder: string
  label: string
  prompts: Prompt[]
  replies: number[]
  // replies: 그 세션의 응답 시각 (위 replies 에도 들어 있다) — 작업마다의 끝을 잡는 데 쓴다
  sessions?: Record<string, SessionInfo & { replies?: number[] }>
  bot?: boolean  // Orca 봇과 나눈 대화 — label 이 봇 이름이다
}

export type Segment = {
  id: string        // 프로젝트 폴더 + 시작 시각 (작업 하나로 나눈 것은 폴더 뒤에 '#', 합친 구간은 '+' 로 이음) — 이름·확정·무시 기록의 키
  label: string     // 프로젝트 이름, 합친 구간은 이름들을 쉼표로 (다른 이름 재료가 없을 때 이름으로 쓴다)
  date: string      // 로컬 'YYYY-MM-DD'
  start: string     // 'HH:MM'
  end: string       // 'HH:MM'
  startMs: number
  endMs: number
  parts: SegmentPart[]  // 이 구간에 글을 보낸 세션들 (먼저 보낸 순) — 세션마다 이름을 하나씩 낸다
}

// 구간 안의 세션 하나 — 이름 재료
export type SegmentPart = SessionInfo & {
  label: string      // 프로젝트 이름 (봇과 나눈 대화면 봇 이름)
  bot?: boolean      // Orca 봇과 나눈 대화
  prompts: string[]  // 이 세션에서 이 구간에 보낸 글
  startMs: number    // 그 프로젝트 구간의 시작·끝, 작업마다 나눴으면 그 작업의 것 (커밋 제목을 찾을 시간)
  endMs: number
}

// 제안에 보여 줄 이름 하나 — 무슨 일(name)을 어느 프로젝트(project)에서 했나. prompts: 그 일에 보낸 글 수 (대표 이름을 고를 때 쓴다)
export type NamedPart = { name: string; project: string; prompts: number }

const LABEL_CHARS = 40  // 합친 구간의 프로젝트 이름 줄 길이

// ── 사람이 친 글 고르기 ──

// 메시지 전체가 이렇게 시작하면 사람이 친 게 아니다 (슬래시 명령 기록, 알림, 다른 도구가 넣은 글)
const MACHINE_START = new RegExp('^(' + [
  '<command-name>', '<command-message>', '<command-args>', '<local-command-', '<task-notification>',
  '<bash-stdout>', '<bash-stderr>', '<user-memory-input>',
  '\\[Request interrupted', 'This session is being continued', 'Caveat:',
  // Orca 가 넣는 글: 작업 배정, 다른 세션의 편지, 그룹 대화 전달, 재시작 안내
  'You are working inside Orca', 'You are responding in the shared group', '────',
  'You have \\d+ orchestration message', 'Orca restarted',
].join('|') + ')')

// 사람이 친 글 앞에 다른 도구가 덧붙이는 문단 — 떼어 내고 남은 것만 본다
const INJECTED_BLOCK = /^\s*(<(system-reminder|orca_context)>[\s\S]*?<\/\2>|\[(Orca|Your (SOUL|MEMORY)\.md|Agent mail)[^\]]*\])\s*/

function rawText(content: unknown): string | null {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return null
  // 도구 결과만 있는 줄은 사람이 보낸 글이 아니다. 이미지와 같이 보낸 글은 글만 본다
  const texts = content.filter((c: any) => c?.type === 'text' && typeof c.text === 'string').map((c: any) => c.text as string)
  return texts.length ? texts.join('\n') : null
}

// 대화 기록 한 줄이 사람이 Claude 에게 보낸 글이면 그 글(앞뒤 덧붙인 것을 뗀), 아니면 null
export function humanText(o: any): string | null {
  if (o?.type !== 'user' || o.isMeta || o.isSidechain || o.isCompactSummary || o.isVisibleInTranscriptOnly) return null
  // `claude -p`·SDK 로 돌린 프로그램이 보낸 글 (채팅 제목 짓기, 브랜치 이름 짓기 등)
  if (o.entrypoint === 'sdk-cli') return null
  // 새 기록에는 누가 보낸 글인지 적혀 있다 — 알림·시스템이 넣은 차례는 뺀다
  if (o.origin?.kind && o.origin.kind !== 'human') return null
  if (o.promptSource === 'system') return null
  if (o.turnOrigin && o.turnOrigin !== 'human' && o.turnOrigin !== 'sdk') return null

  let text = rawText(o.message?.content)
  if (text == null) return null
  const injected = INJECTED_BLOCK.test(text)
  while (INJECTED_BLOCK.test(text)) text = text.replace(INJECTED_BLOCK, '')
  // Orca 는 덧붙인 문단 뒤에 규칙·목록을 이어 붙이고, 사람이 친 글은 맨 끝 문단에 온다
  if (injected) {
    if (/orca bot suggest/.test(text)) return null  // 사람 없이 도는 "둘러보기" 차례
    const paras = text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
    text = paras[paras.length - 1] ?? ''
    // 맨 끝 문단도 Orca 가 쓴 안내면 (명령 안내, 주인에게 하라는 말, 규칙 목록) 사람 글이 없는 차례다
    if (/^(\[|Orca:|- |#|Original human instruction)|`orca |\byour owner\b/.test(text)) return null
  }
  text = text.trim()
  if (!text || MACHINE_START.test(text)) return null
  return text.replace(/\s+/g, ' ').slice(0, PROMPT_CHARS)
}

// 세션 제목 줄 — 시각이 없는 줄이라 since 와 상관없이 읽는다. 모양이 다르면 건너뛴다.
// 에이전트 이름 줄(agent-name)은 읽지 않는다
function collectTitle(o: any, acc: FileActivity): boolean {
  const field = o.type === 'custom-title' ? 'customTitle' : o.type === 'ai-title' ? 'aiTitle' : null
  if (!field) return false
  const v = typeof o[field] === 'string' ? cleanName(o[field]) : ''
  if (v) acc[field] = v
  return true
}

// 여러 세션에 똑같이 붙은 /rename 제목 — 세션을 띄운 도구가 붙인 이름('Home' 등)이라 한 일을 말해 주지 않는다.
// 기록 형식으로는 사람이 붙인 제목과 구분되지 않아서, 되풀이되는지로 가린다
export function sharedTitles(files: SessionInfo[]): Set<string> {
  const seen = new Set<string>()
  const shared = new Set<string>()
  for (const { customTitle: t } of files) {
    if (!t) continue
    if (seen.has(t)) shared.add(t)
    seen.add(t)
  }
  return shared
}

// 파일 하나에서 모은 세션 정보 — 여러 세션에 되풀이되는 /rename 제목(shared)은 뺀다
export function sessionInfo(a: SessionInfo, shared?: Set<string>): SessionInfo {
  const custom = a.customTitle && !shared?.has(a.customTitle) ? a.customTitle : undefined
  return { customTitle: custom, aiTitle: a.aiTitle, cwd: a.cwd }
}

// 대화 기록 한 줄을 읽어 acc 에 모은다. since(ms) 보다 앞선 것은 버린다
export function collectActivity(o: any, acc: FileActivity, since: number): void {
  if (!o || typeof o !== 'object') return
  if (collectTitle(o, acc)) return
  if (!o.timestamp || o.isSidechain) return
  const t = new Date(o.timestamp).getTime()
  if (isNaN(t) || t < since) return
  if (!acc.cwd && typeof o.cwd === 'string') acc.cwd = o.cwd
  if (o.type === 'assistant') {
    acc.replies.push(t)
    return
  }
  const text = humanText(o)
  if (text) acc.prompts.push({ key: o.uuid ?? `${t}:${text}`, t, text })
}

// ── 프로젝트 이름 ──

// 작업 폴더(cwd)의 마지막 이름, 없으면 기록 폴더 이름('C--Users-me-code-mars')의 마지막 조각
export function projectLabel(folder: string, cwd?: string): string {
  const fromCwd = cwd?.split(/[\\/]+/).filter(Boolean).pop()
  if (fromCwd && !/^[A-Za-z]:$/.test(fromCwd)) return fromCwd
  return folder.split('-').filter(Boolean).pop() ?? folder
}

// Orca 봇의 작업 폴더(~/.orca/bots/<봇>)면 봇 이름이 적힌 파일의 경로, 아니면 null
export function orcaBotFile(cwd?: string): string | null {
  return cwd && /[\\/]\.orca[\\/]bots[\\/][^\\/]+[\\/]?$/.test(cwd) ? cwd.replace(/[\\/]+$/, '') + '/bot.json' : null
}

// 그 파일(bot.json)에 적힌 봇 이름 — 못 읽는 모양이면 null
export function orcaBotName(json: string): string | null {
  try {
    const name = JSON.parse(json)?.name
    return (typeof name === 'string' && cleanName(name)) || null
  } catch {
    return null
  }
}

// ── 구간 묶기 ──

const pad = (n: number) => String(n).padStart(2, '0')
export function localDay(t: number): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
function localHM(t: number): string {
  const d = new Date(t)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
// 끝 시각은 분 단위로 올린다 (12:30:20 에 끝난 응답이면 12:31). 자정을 넘기면 '24:00'
function localHMCeil(t: number): string {
  const up = Math.ceil(t / 60_000) * 60_000
  return localDay(up) === localDay(t) ? localHM(up) : '24:00'
}

type Event = { t: number; text?: string; session?: string }
// 이어진 활동 한 덩어리 — 아직 진행 중인 것, 너무 짧은 것도 들어 있다.
// prompts: 세션(없으면 '')별로 보낸 글 — 글을 먼저 보낸 세션 순
type Run = { start: number; end: number; prompts: Map<string, { t: number; text: string }[]> }

// 프로젝트 하나의 글·응답을 시간순으로 훑어 이어진 덩어리로 묶는다.
// - 덩어리는 사람이 보낸 글로만 시작한다.
// - 직전 활동(글 또는 응답)에서 GAP 안에 온 글·응답은 이어 붙인다. 사람 글 없이 GAP 넘게 떨어진 응답은 버린다.
// - 날짜가 바뀌면 나눈다 (자정을 넘겨 이어진 활동은 다음 날 덩어리로 새로 시작).
function buildRuns(p: ProjectActivity): Run[] {
  const seen = new Set<string>()
  const events: Event[] = []
  // 이어 하기·분기한 세션은 앞 대화를 복사해 두므로 같은 글이 여러 파일에 있다
  for (const pr of p.prompts) {
    if (seen.has(pr.key)) continue
    seen.add(pr.key)
    events.push({ t: pr.t, text: pr.text, session: pr.session })
  }
  for (const t of p.replies) events.push({ t })
  events.sort((a, b) => a.t - b.t)

  const out: Run[] = []
  let cur: Run | null = null
  for (const ev of events) {
    const continues = cur && ev.t - cur.end <= GAP_MS
    if (continues && localDay(ev.t) === localDay(cur!.start)) {
      cur!.end = Math.max(cur!.end, ev.t)
    } else {
      // 자정을 넘겨 이어진 활동은 응답이라도 다음 날 덩어리를 시작한다
      cur = ev.text != null || continues ? { start: ev.t, end: ev.t, prompts: new Map() } : null
      if (cur) out.push(cur)
    }
    if (cur && ev.text) {
      const key = ev.session ?? ''
      cur.prompts.set(key, [...(cur.prompts.get(key) ?? []), { t: ev.t, text: ev.text }])
    }
  }
  return out
}

// 끝난 덩어리 — 너무 짧은 것, now 기준으로 아직 GAP 이 지나지 않은 것(진행 중)은 뺀다
const endedRuns = (p: ProjectActivity, now: number): Run[] =>
  buildRuns(p).filter(r => r.end - r.start >= MIN_SEGMENT_MS && now - r.end >= GAP_MS)

const segment = (p: ProjectActivity, id: string, startMs: number, endMs: number, parts: SegmentPart[]): Segment => ({
  id, label: p.label, date: localDay(startMs), start: localHM(startMs), end: localHMCeil(endMs), startMs, endMs, parts,
})

// 덩어리에 글을 보낸 세션 하나 — 이름 재료. 시작·끝을 주지 않으면 덩어리의 것
function runPart(p: ProjectActivity, r: Run, session: string, startMs = r.start, endMs = r.end): SegmentPart {
  const { replies: _, ...info } = p.sessions?.[session] ?? {}
  return { ...info, label: p.label, bot: p.bot, prompts: r.prompts.get(session)!.map(x => x.text), startMs, endMs }
}

const runSegment = (p: ProjectActivity, r: Run): Segment =>
  segment(p, `${p.folder}@${r.start}`, r.start, r.end, [...r.prompts.keys()].map(s => runPart(p, r, s)))

// 끝난 작업 구간 — 프로젝트의 이어진 활동 하나가 한 구간
export function buildSegments(p: ProjectActivity, now: number): Segment[] {
  return endedRuns(p, now).map(r => runSegment(p, r))
}

// 덩어리를 작업(세션)마다 나눈다 — 그 세션의 첫 글부터 마지막 글·응답까지.
// 너무 짧은 세션은 따로 내지 않고 시간이 가장 가까운 작업에 이름만 붙인다. 나눌 것이 없으면 덩어리 그대로 한 작업.
// id 에는 세션을 적지 않는다: 이어 하기로 복사된 글은 어느 파일의 것으로 읽힐지 달라질 수 있다.
// '#' 은 덩어리 전체의 id 와 가르는 표시 — 첫 작업은 덩어리와 시작 시각이 같다 (폴더 이름에는 '#' 이 없다)
function runTasks(p: ProjectActivity, r: Run): Segment[] {
  const spans = [...r.prompts].map(([session, prompts]) => {
    const start = prompts[0].t
    const end = (p.sessions?.[session]?.replies ?? [])
      .reduce((last, t) => (t > last && t <= r.end ? t : last), prompts[prompts.length - 1].t)
    return { start, end, part: runPart(p, r, session, start, end) }
  })
  const isLong = (s: { start: number; end: number }) => s.end - s.start >= MIN_SEGMENT_MS
  const tasks = spans.filter(isLong).map(s => ({ ...s, parts: [s.part] }))
  if (tasks.length < 2) return [runSegment(p, r)]
  for (const s of spans.filter(s => !isLong(s))) {
    const away = (t: { start: number; end: number }) => Math.max(0, t.start - s.end, s.start - t.end)
    tasks.reduce((a, b) => (away(b) < away(a) ? b : a)).parts.push(s.part)
  }
  return tasks.map(t => segment(p, `${p.folder}#@${t.start}`, t.start, t.end, t.parts))
}

// ── 제안 이름 ──

// 한 줄로 만들고 길면 자른다
export function cleanName(text: string): string {
  const s = text.replace(/\s+/g, ' ').trim()
  return s.length > NAME_CHARS ? s.slice(0, NAME_CHARS - 1).trimEnd() + '…' : s
}

// 뜻 없는 짧은 대답 — 이름으로 쓰지 않는다
const FILLER = /^(ㅇㅇ|ㅇㅋ|ㄱㄱ|고고|응|네|넵|예|아니|아니요|좋아|계속|진행|확인|고마워|감사|ok|okay|yes|yep|no|nope|continue|go on|go ahead|proceed|thanks|thank you|lgtm|next)+$/i
const MIN_NAME_LETTERS = 4

// 사람이 친 글 하나를 이름으로 다듬는다 — 첫 문장만, 부탁하는 말머리·말끝은 뗀다. 쓸 만하지 않으면 null
export function promptName(text: string): string | null {
  let s = text.replace(/\[Image #\d+\]/g, ' ')
  // 마크다운 링크는 글자만 남긴다 ('[이력서](bot:f36…' → '이력서'). 큰따옴표는 뗀다
  s = s.replace(/\[([^\]]*)\]\([^)\s]*\)?/g, '$1').replace(/["“”]/g, '')
  s = s.replace(/\s+/g, ' ').trim()
  s = s.split(/(?<=[.!?。])\s/)[0]
  s = s.replace(/[\s.!?~。…,]+$/, '')
  s = s.replace(/^(please|pls|can you|could you|would you)\s+/i, '').replace(/[\s,]+(please|pls)$/i, '')
  // '수정해줘' → '수정', '고쳐줘' → '고쳐'
  s = s.replace(/\s*(좀\s*)?부탁(해|해요|합니다|드려요|드립니다)?$/, '')
  s = s.replace(/\s?(해|하여)\s?(줘|줘요|주세요|줄래|줄래요|주라|주실래요|주십시오|봐|봐줘|보자)$/, '')
  s = s.replace(/\s?(줘|줘요|주세요|줄래|줄래요|주라)$/, '')
  s = s.replace(/[\s.!?~。…,]+$/, '').trim()
  const letters = s.replace(/[^\p{L}\p{N}]+/gu, '')
  if (letters.length < MIN_NAME_LETTERS || FILLER.test(letters) || FILLER.test(s)) return null
  return cleanName(s)
}

// 세션 하나의 이름 — 처음 나오는 것을 쓴다:
// /rename 으로 붙인 제목 → 자동으로 붙은 제목 → 그 시간에 만든 커밋 제목(commit, 부르는 쪽이 찾아 준다)
// → 사람이 처음 친 글을 다듬은 것 → 프로젝트 이름.
// 봇과 나눈 대화는 처음 친 글을 쓰지 않고 봇 이름으로 부른다 — 길게 이어지는 채팅이라 첫 글이 한 일을 말해 주지 않는다
export function partName(p: SegmentPart, commit?: string | null): string {
  for (const title of [p.customTitle, p.aiTitle, commit]) {
    const name = title && cleanName(title)
    if (name) return name
  }
  for (const text of p.bot ? [] : p.prompts) {
    const name = promptName(text)
    if (name) return name
  }
  return p.label
}

// 구간의 이름들 — 세션마다 하나씩, 글을 먼저 보낸 순. 같은 이름은 한 번만 (이어 한 세션은 제목이 같다 — 글 수는 더한다)
export function segmentNames(s: Segment, commitOf?: (p: SegmentPart) => string | null | undefined): NamedPart[] {
  const out: NamedPart[] = []
  for (const p of s.parts) {
    const name = partName(p, commitOf?.(p))
    const same = out.find(n => n.name === name)
    if (same) same.prompts += p.prompts.length
    else out.push({ name, project: p.label, prompts: p.prompts.length })
  }
  return out.length ? out : [{ name: s.label, project: s.label, prompts: 0 }]
}

const TITLE_NAMES = 2  // 제목에 그대로 이어 붙이는 이름 수

// 제안의 제목 — 이름이 둘까지면 이어 붙이고, 더 많으면 글을 가장 많이 보낸 일 하나와 나머지 수만 적는다
// (more: '이름 외 N건' 글. 모든 이름은 제안 패널의 목록에 따로 나온다)
export function joinNames(names: NamedPart[], more: (name: string, rest: number) => string): string {
  if (names.length <= TITLE_NAMES) return names.map(n => n.name).join(' · ')
  const lead = names.reduce((a, b) => (b.prompts > a.prompts ? b : a))
  return more(lead.name, names.length - 1)
}

// 여러 프로젝트 이름을 한 줄로
function joinLabels(labels: string[]): string {
  const joined = [...new Set(labels)].join(', ')
  return joined.length > LABEL_CHARS ? joined.slice(0, LABEL_CHARS - 1) + '…' : joined
}

// ── 되풀이되는 지시문 ──

export const REPEAT_MIN_CHARS = 100  // 이보다 짧은 글은 되풀이돼도 사람이 친 것으로 둔다 ('ㅇㅇ', 'commit, push' 등)
export const REPEAT_SCAN_DAYS = 7    // 되풀이를 찾으려고 적어도 이만큼은 읽는다 (제안 기간이 더 짧아도)

// 자동으로 도는 지시문 — 사람 글로 잡혔지만 길고(REPEAT_MIN_CHARS 이상), 서로 다른 날에 글자 하나 다르지 않게 되풀이된 글.
// 스케줄러가 날마다 같은 지시문을 보내는 것을 사람이 한 일로 치지 않으려고 쓴다. 프로젝트를 가리지 않고 견준다.
// 같은 날 두 번은 되풀이로 치지 않는다 (사람이 같은 글을 다시 보낸 것일 수 있다)
export function repeatedPrompts(projects: ProjectActivity[]): Set<string> {
  const days = new Map<string, Set<string>>()
  for (const p of projects) {
    for (const { t, text } of p.prompts) {
      if (text.length < REPEAT_MIN_CHARS) continue
      let seen = days.get(text)
      if (!seen) days.set(text, (seen = new Set()))
      seen.add(localDay(t))
    }
  }
  return new Set([...days].filter(([, seen]) => seen.size >= 2).map(([text]) => text))
}

// ── 지금 작업 중 ──

// 지금 이어지고 있는 작업 — 프로젝트마다 마지막 덩어리가 아직 끝나지 않았으면(마지막 활동에서 GAP 이 안 지남) 그 덩어리.
// 끝난 구간만 제안하므로 (buildSegments), 덩어리는 지금 작업 중이거나 제안 대상이거나 둘 중 하나다.
// 여럿이면 시작은 가장 이른 것, 이름은 그 덩어리에서 글을 가장 많이 보낸 프로젝트 하나 (같으면 먼저 시작한 것)
export function liveActivity(projects: ProjectActivity[], now: number): LiveActivity | null {
  const live: Array<Run & { label: string }> = []
  for (const p of projects) {
    const last = buildRuns(p).pop()
    if (last && now - last.end < GAP_MS) live.push({ ...last, label: p.label })
  }
  if (!live.length) return null
  live.sort((a, b) => a.start - b.start)
  const startMs = live[0].start
  const count = (r: Run) => [...r.prompts.values()].reduce((n, texts) => n + texts.length, 0)
  const lead = live.reduce((a, b) => (count(b) > count(a) ? b : a))
  return { project: lead.label, date: localDay(startMs), start: localHM(startMs), startMs }
}

// 같은 날 시간이 겹치거나 맞닿는 구간을 합친다 — 함께 끝난 작업을 알림 하나로 알릴 때 쓴다.
// 시작은 가장 이른 시각, 끝은 가장 늦은 시각. 세션들(이름 재료)은 먼저 시작한 프로젝트의 것부터 모두 둔다.
export function mergeSegments(segments: Segment[]): Segment[] {
  const sorted = [...segments].sort((a, b) => a.startMs - b.startMs)
  const groups: Segment[][] = []
  let groupEnd = -1
  for (const s of sorted) {
    const last = groups[groups.length - 1]
    if (last && s.date === last[0].date && s.startMs <= groupEnd) {
      last.push(s)
      groupEnd = Math.max(groupEnd, s.endMs)
    } else {
      groups.push([s])
      groupEnd = s.endMs
    }
  }
  return groups.map(g => {
    if (g.length === 1) return g[0]
    const latest = g.reduce((a, b) => (b.endMs > a.endMs ? b : a))
    return {
      id: g.map(s => s.id).join('+'),
      label: joinLabels(g.map(s => s.label)),
      date: g[0].date,
      start: g[0].start,
      end: latest.end,
      startMs: g[0].startMs,
      endMs: latest.endMs,
      parts: g.flatMap(s => s.parts),
    }
  })
}

// 확정·무시하지 않은 끝난 작업들 — 겹쳐도 작업마다 따로 낸다 (합쳐 보이는 것은 주 보기가 한다).
// 예전에는 프로젝트의 덩어리를 통째로 확정·무시했다 — 그 덩어리가 처리돼 있으면(handled 의 키) 안의 작업도 모두 뺀다.
// 되풀이되는 지시문(repeatedPrompts)은 사람 글로 치지 않고 구간을 묶는다 — 그것만으로 이어진 구간은 생기지 않는다
export function openSegments(projects: ProjectActivity[], now: number, handled: Record<string, unknown>): Segment[] {
  const auto = repeatedPrompts(projects)
  return projects
    .map(p => auto.size ? { ...p, prompts: p.prompts.filter(x => !auto.has(x.text)) } : p)
    .flatMap(p => endedRuns(p, now).filter(r => !handled[`${p.folder}@${r.start}`]).flatMap(r => runTasks(p, r)))
    .filter(s => !handled[s.id])
}
