import fs from 'fs'
import { homedir } from 'os'
import { join, relative, sep } from 'path'
import readline from 'readline'
import { collectActivity, FileActivity, localDay, orcaBotFile, orcaBotName, projectLabel, ProjectActivity, sessionInfo, sharedTitles } from './claudeActivity'
import type { ClaudeHealth, DayUsage, UsageByDay } from '../shared/claude'
import { HealthCounts, judgeHealth } from './claudeHealth'

// Claude Code 가 남기는 대화 기록(~/.claude/projects/**/*.jsonl)에서 날짜별 토큰 사용량을 모은다.
// 대화 기록은 Claude Code 가 오래된 것부터 지우므로, 모은 결과는 MARS 쪽에 따로 쌓아 둔다 (mergeUsage).
// 읽기만 한다 — 여기서 읽은 것은 어디로도 보내지 않는다.

type Entry = { day: string; model: string; input: number; output: number; cacheWrite: number; cacheRead: number }
type FileInfo = { path: string; size: number; mtimeMs: number }

// 파일별 읽은 결과 — 크기·수정 시각이 그대로면 다시 읽지 않는다 (앱이 켜져 있는 동안만).
// activity 는 '코딩 작업 제안'을 켰을 때만 같이 모은다 (사용자가 보낸 글과 세션 제목이 들어 있다)
// noId·userLines 는 형식이 바뀌었는지 보는 데만 쓴다 (judgeHealth)
type Parsed = FileInfo & {
  entries: Map<string, Entry>
  noId: number       // 사용량이 있는데 message.id 가 없는 응답 줄
  activity?: FileActivity & { since: number; userLines: number }  // userLines: '"type":"user"' 로 골라 읽은 줄
}
const fileCache = new Map<string, Parsed>()

export const dayTotal = (d: DayUsage): number => d.input + d.output + d.cacheWrite + d.cacheRead

function projectsDir(): string {
  return join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects')
}

// 기록은 projects/<프로젝트>/<세션>.jsonl 과 그 아래 몇 단계(서브에이전트)에만 있다.
// 심볼릭 링크를 따라가므로, 링크가 돌고 돌아도 끝나도록 깊이를 막아 둔다
const MAX_DEPTH = 6

// 기록 폴더를 훑으며 센 것 — rootFound: projects 폴더를 읽었나, total: since 와 상관없이 본 .jsonl 수
type ListStats = { rootFound: boolean; total: number }

// since(ms) 뒤로 수정된 기록만 고른다
async function listTranscripts(dir: string, since: number, stats: ListStats, out: FileInfo[] = [], depth = 0): Promise<FileInfo[]> {
  let names: string[]
  try {
    names = await fs.promises.readdir(dir)
  } catch {
    return out  // Claude Code 를 안 쓰거나 폴더를 못 읽으면 빈 결과
  }
  stats.rootFound = true
  for (const name of names) {
    const path = join(dir, name)
    try {
      const st = await fs.promises.stat(path)  // 심볼릭 링크도 따라간다
      if (st.isDirectory()) { if (depth < MAX_DEPTH) await listTranscripts(path, since, stats, out, depth + 1) }
      else if (name.endsWith('.jsonl')) {
        stats.total++
        if (st.mtimeMs >= since) out.push({ path, size: st.size, mtimeMs: st.mtimeMs })
      }
    } catch { /* 읽는 사이 지워진 파일 */ }
  }
  return out
}

// 세션 제목 줄 (/rename 제목, 자동 제목) — 줄 맨 앞이 이 모양이다
const TITLE_LINE = /^\{"type":"(custom-title|ai-title)"/

// activitySince 를 주면 그 뒤의 사람이 보낸 글·응답 시각과 세션 제목도 같이 모은다 (한 번 읽을 때 같이)
async function parseTranscript(path: string, activitySince?: number): Promise<Pick<Parsed, 'entries' | 'noId' | 'activity'>> {
  const entries = new Map<string, Entry>()
  let noId = 0
  const activity: Parsed['activity'] = activitySince != null ? { prompts: [], replies: [], since: activitySince, userLines: 0 } : undefined
  const lines = readline.createInterface({ input: fs.createReadStream(path, 'utf-8'), crlfDelay: Infinity })
  for await (const line of lines) {
    const hasUsage = line.includes('"usage"')
    const isUser = !!activity && line.includes('"type":"user"')
    if (!hasUsage && !isUser && !(activity && TITLE_LINE.test(line))) continue
    if (isUser) activity!.userLines++
    let o: any
    try { o = JSON.parse(line) } catch { continue }
    if (activity) collectActivity(o, activity, activitySince!)
    const usage = hasUsage && o?.message?.usage
    if (o?.type !== 'assistant' || !usage || !o.timestamp) continue
    const time = new Date(o.timestamp)
    if (isNaN(time.getTime())) continue
    const e: Entry = {
      day: localDay(time.getTime()),
      model: o.message.model ?? 'unknown',
      input: usage.input_tokens ?? 0,
      output: usage.output_tokens ?? 0,
      cacheWrite: usage.cache_creation_input_tokens ?? 0,
      cacheRead: usage.cache_read_input_tokens ?? 0,
    }
    if (o.message.id == null && e.input + e.output + e.cacheWrite + e.cacheRead > 0) noId++
    // 한 응답이 여러 줄로 나뉘어 기록된다 — 같은 키는 마지막 줄(최종 사용량)이 남는다
    entries.set(`${o.message.id}:${o.requestId}`, e)
  }
  return { entries, noId, activity }
}

// 쌓아 둔 기록이 있으면 그 마지막 날의 전날 0시부터 수정된 파일만 읽는다. 지난 날짜의 사용량은 바뀌지 않고,
// 그 뒤에 쓴 응답이 든 파일은 반드시 그 뒤에 수정됐으므로 마지막 날부터는 빠짐없이 다시 세어진다.
// (하루 앞당긴 건 시간대가 바뀌었을 때를 위한 여유.) 그보다 앞선 날은 일부만 세어지지만 mergeUsage 가 쌓아 둔 값을 지킨다.
function scanSince(stored: UsageByDay): number {
  const lastDay = Object.keys(stored).sort().pop()
  if (!lastDay) return 0  // 처음엔 전부
  const d = new Date(lastDay + 'T00:00:00')
  d.setDate(d.getDate() - 1)
  return d.getTime()
}

export type ScanResult = {
  usage: UsageByDay
  activity: ProjectActivity[] | null  // activitySince 를 줬을 때만 — 프로젝트(기록 폴더)별 사람이 보낸 글과 응답 시각
  health: ClaudeHealth
}

// stored: 쌓아 둔 토큰 사용량 — null 이면 사용량은 세지 않는다 (토큰 사용량 표시를 껐을 때).
// activitySince(ms) 를 주면 그 뒤에 수정된 파일까지 읽고, 그 뒤의 활동도 같이 모은다.
// 안 주면 사용자가 보낸 글은 읽지 않고, 전에 모아 둔 것도 버린다. 둘 다 없으면 아무 파일도 읽지 않는다.
export async function scanClaudeUsage(stored: UsageByDay | null, activitySince?: number): Promise<ScanResult> {
  const root = projectsDir()
  const since = Math.min(stored ? scanSince(stored) : Infinity, activitySince ?? Infinity)
  if (since === Infinity) {
    fileCache.clear()
    return { usage: {}, activity: null, health: { status: 'ok', dir: root } }  // 읽지 않았으니 판정하지 않는다
  }
  const stats: ListStats = { rootFound: false, total: 0 }
  const files = (await listTranscripts(root, since, stats)).sort((a, b) => a.path.localeCompare(b.path))
  const live = new Set(files.map(f => f.path))
  for (const path of fileCache.keys()) if (!live.has(path)) fileCache.delete(path)

  for (const f of files) {
    const cached = fileCache.get(f.path)
    const unchanged = cached && cached.size === f.size && cached.mtimeMs === f.mtimeMs
    if (unchanged && activitySince == null) {
      delete cached.activity
      continue
    }
    // 같은 파일이라도 활동을 안 모았거나 더 앞에서부터 필요하면 다시 읽는다
    if (unchanged && cached.activity && cached.activity.since <= activitySince!) continue
    try {
      fileCache.set(f.path, { ...f, ...await parseTranscript(f.path, activitySince) })
    } catch { /* 못 읽은 파일은 다음에 다시 */ }
  }

  const days: UsageByDay = {}
  const seen = new Set<string>()  // 이어 하기·분기한 세션은 앞 대화를 복사해 두므로 파일끼리도 겹친다
  for (const { entries } of stored ? fileCache.values() : []) {
    for (const [key, e] of entries) {
      if (seen.has(key)) continue
      seen.add(key)
      const total = e.input + e.output + e.cacheWrite + e.cacheRead
      if (total === 0) continue
      const d = (days[e.day] ??= { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, messages: 0, models: {} })
      d.input += e.input
      d.output += e.output
      d.cacheWrite += e.cacheWrite
      d.cacheRead += e.cacheRead
      d.messages += 1
      d.models[e.model] = (d.models[e.model] ?? 0) + e.output
    }
  }
  return {
    usage: days,
    activity: activitySince != null ? groupActivity(root, activitySince) : null,
    health: { status: judgeHealth(countHealth(stats, stored ? Object.keys(stored).length : 0, activitySince != null)), dir: root },
  }
}

// 지금 캐시에 든(기간 안의) 파일들에서 judgeHealth 재료를 센다
function countHealth(stats: ListStats, stored: number, withActivity: boolean): HealthCounts {
  const c: HealthCounts = { ...stats, stored, files: fileCache.size, entries: 0, noId: 0 }
  if (withActivity) c.activity = { replies: 0, userLines: 0 }
  for (const p of fileCache.values()) {
    c.entries += p.entries.size
    c.noId += p.noId
    if (c.activity && p.activity) {
      c.activity.replies += p.activity.replies.length
      c.activity.userLines += p.activity.userLines
    }
  }
  return c
}

// 파일별로 모은 활동을 프로젝트(projects 바로 아래 폴더)별로 합친다
function groupActivity(root: string, since: number): ProjectActivity[] {
  const byFolder = new Map<string, ProjectActivity & { cwd?: string }>()
  const shared = sharedTitles([...fileCache.values()].flatMap(f => f.activity ?? []))
  for (const [path, { activity }] of fileCache) {
    if (!activity) continue
    const folder = relative(root, path).split(sep)[0]
    const p = byFolder.get(folder) ?? { folder, label: '', prompts: [], replies: [], sessions: {} }
    p.cwd ??= activity.cwd
    const replies = activity.replies.filter(t => t >= since)
    p.sessions![path] = { ...sessionInfo(activity, shared), replies }
    p.prompts.push(...activity.prompts.filter(x => x.t >= since).map(x => ({ ...x, session: path })))
    p.replies.push(...replies)
    byFolder.set(folder, p)
  }
  return [...byFolder.values()].map(({ cwd, ...p }) => {
    const bot = botName(cwd)
    return bot ? { ...p, label: bot, bot: true } : { ...p, label: projectLabel(p.folder, cwd) }
  })
}

// 작업 폴더가 Orca 봇의 것이면 그 봇의 이름 (폴더 이름은 'bot-20' 같은 번호라 뜻이 없다). 읽을 때마다 다시 본다 — 이름을 바꿨을 수 있다
function botName(cwd?: string): string | null {
  const file = orcaBotFile(cwd)
  if (!file) return null
  try {
    return orcaBotName(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

// 쌓아 둔 기록에 새로 읽은 결과를 합친다. 하루 사용량은 줄어들 일이 없으므로 더 큰 쪽이 맞다 —
// 대화 기록이 지워져 새 결과가 작아진 날은 쌓아 둔 값을 그대로 둔다.
export function mergeUsage(stored: UsageByDay, fresh: UsageByDay): UsageByDay {
  const merged = { ...stored }
  for (const [day, usage] of Object.entries(fresh)) {
    if (!merged[day] || dayTotal(usage) >= dayTotal(merged[day])) merged[day] = usage
  }
  return merged
}
