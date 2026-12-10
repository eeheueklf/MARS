// Claude Code 대화 기록에서 "사람이 Claude 와 일한 시간 구간"을 만든다.
// 파일 읽기는 claudeUsage.ts 가 하고, 여기는 한 줄씩 넘겨받아 고르고 묶는 순수 함수만 둔다 (test/ 에서 node 로 바로 시험).

export const GAP_MS = 45 * 60_000        // 이 안에 이어지면 한 구간
export const MIN_SEGMENT_MS = 5 * 60_000 // 이보다 짧은 구간은 버린다
const PROMPT_CHARS = 300                 // 사용자 글 하나에서 남겨 두는 길이 (요약에 쓰는 만큼만)

export type Prompt = { key: string; t: number; text: string }
// 기록 파일 하나에서 모은 것 — 사람이 보낸 글과 응답 시각
export type FileActivity = { prompts: Prompt[]; replies: number[]; cwd?: string }
// 프로젝트(기록 폴더) 하나에 모인 것
export type ProjectActivity = { folder: string; label: string; prompts: Prompt[]; replies: number[] }

export type Segment = {
  id: string        // 프로젝트 폴더 + 시작 시각 (합친 구간은 '+' 로 이음) — 이름·확정·무시 기록의 키
  label: string     // 프로젝트 이름, 합친 구간은 이름들을 쉼표로 (요약을 못 받았을 때 이름으로 쓴다)
  date: string      // 로컬 'YYYY-MM-DD'
  start: string     // 'HH:MM'
  end: string       // 'HH:MM'
  startMs: number
  endMs: number
  prompts: string[] // 이 구간에 보낸 글 (요약 재료)
}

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

// 대화 기록 한 줄을 읽어 acc 에 모은다. since(ms) 보다 앞선 것은 버린다
export function collectActivity(o: any, acc: FileActivity, since: number): void {
  if (!o?.timestamp || o.isSidechain) return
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

type Event = { t: number; text?: string }
// 이어진 활동 한 덩어리 — 아직 진행 중인 것, 너무 짧은 것도 들어 있다
type Run = { start: number; end: number; prompts: string[] }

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
    events.push({ t: pr.t, text: pr.text })
  }
  for (const t of p.replies) events.push({ t })
  events.sort((a, b) => a.t - b.t)

  const out: Run[] = []
  let cur: Run | null = null
  for (const ev of events) {
    const continues = cur && ev.t - cur.end <= GAP_MS
    if (continues && localDay(ev.t) === localDay(cur!.start)) {
      cur!.end = Math.max(cur!.end, ev.t)
      if (ev.text) cur!.prompts.push(ev.text)
      continue
    }
    // 자정을 넘겨 이어진 활동은 응답이라도 다음 날 덩어리를 시작한다
    cur = ev.text != null || continues ? { start: ev.t, end: ev.t, prompts: ev.text ? [ev.text] : [] } : null
    if (cur) out.push(cur)
  }
  return out
}

// 끝난 작업 구간 — 너무 짧은 것, now 기준으로 아직 GAP 이 지나지 않은 것(진행 중)은 내지 않는다
export function buildSegments(p: ProjectActivity, now: number): Segment[] {
  return buildRuns(p)
    .filter(r => r.end - r.start >= MIN_SEGMENT_MS && now - r.end >= GAP_MS)
    .map(r => ({
      id: `${p.folder}@${r.start}`,
      label: p.label,
      date: localDay(r.start),
      start: localHM(r.start),
      end: localHMCeil(r.end),
      startMs: r.start,
      endMs: r.end,
      prompts: r.prompts,
    }))
}

// 여러 프로젝트 이름을 한 줄로
function joinLabels(labels: string[]): string {
  const joined = [...new Set(labels)].join(', ')
  return joined.length > LABEL_CHARS ? joined.slice(0, LABEL_CHARS - 1) + '…' : joined
}

// ── 지금 작업 중 ──

export const LIVE_MS = 10 * 60_000  // 마지막 글·응답이 이 안이면 지금 작업 중으로 본다

export type LiveActivity = {
  project: string  // 프로젝트 이름 (여럿이면 쉼표로)
  date: string     // 시작한 날 'YYYY-MM-DD'
  start: string    // 'HH:MM'
  startMs: number
}

// 지금 이어지고 있는 작업 — 프로젝트마다 마지막 덩어리가 방금까지 이어졌으면 그 덩어리. 여럿이면 가장 이른 시작
export function liveActivity(projects: ProjectActivity[], now: number): LiveActivity | null {
  const live: Array<Run & { label: string }> = []
  for (const p of projects) {
    const last = buildRuns(p).pop()
    if (last && now - last.end <= LIVE_MS) live.push({ ...last, label: p.label })
  }
  if (!live.length) return null
  live.sort((a, b) => a.start - b.start)
  const startMs = live[0].start
  return { project: joinLabels(live.map(r => r.label)), date: localDay(startMs), start: localHM(startMs), startMs }
}

// 여러 프로젝트를 동시에 오가며 한 일은 한 제안으로 — 같은 날 시간이 겹치거나 맞닿는 구간을 합친다.
// 시작은 가장 이른 시각, 끝은 가장 늦은 시각. 요약 재료는 프로젝트마다 번갈아 뽑아 앞쪽에 고루 들어가게 한다.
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
    const prompts: string[] = []
    const longest = Math.max(...g.map(s => s.prompts.length))
    for (let i = 0; i < longest; i++) for (const s of g) if (i < s.prompts.length) prompts.push(s.prompts[i])
    return {
      id: g.map(s => s.id).join('+'),
      label: joinLabels(g.map(s => s.label)),
      date: g[0].date,
      start: g[0].start,
      end: latest.end,
      startMs: g[0].startMs,
      endMs: latest.endMs,
      prompts,
    }
  })
}
