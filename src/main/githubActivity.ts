// GitHub 의 PR 과 그 안의 커밋 시각에서 "작업한 것으로 보이는 시간 구간"을 어림한다.
// 클라우드에서 돌린 Claude Code 처럼 이 컴퓨터에 대화 기록이 남지 않는 작업을 달력에 올리려고 쓴다.
// GitHub 에서 읽는 일은 github.ts 가 하고, 여기는 고르고 묶는 순수 함수만 둔다 (test/ 에서 node 로 바로 시험).

import { buildRuns, GAP_MS, localDay, localHM, localHMCeil, MIN_SEGMENT_MS } from './claudeActivity'
import type { NamedPart, ProjectActivity } from './claudeActivity'

export const COMMIT_GAP_MS = 45 * 60_000  // 커밋은 대화보다 드물게 남는다 — 이 안에 이어지면 한 구간
export const LEAD_MS = 20 * 60_000        // 첫 커밋 앞에 작업한 것으로 치는 시간 (커밋은 일이 끝난 뒤에 남는다)

export type GithubCommit = { sha: string; t: number; login: string | null; bot: boolean; merge: boolean }
export type GithubPull = {
  repo: string     // 'owner/name'
  number: number
  title: string
  createdMs: number
  commits: GithubCommit[]
}

// 구간 하나 — id 는 그 구간의 커밋마다 '저장소@시각' 을 '+' 로 이은 것 (합친 제안의 id 와 같은 모양).
// 확정·무시를 커밋마다 적어 두므로, 나중에 앞뒤로 커밋이 더 올라와도 처리한 시간이 다시 뜨지 않는다
export type GithubSegment = {
  id: string
  label: string
  date: string
  start: string
  end: string
  startMs: number
  endMs: number
  names: NamedPart[]  // PR 마다 하나
}

const ID_PREFIX = 'github:'

// 내 PR 에 든 커밋이라도 다른 사람이 만든 것은 뺀다.
// 클라우드의 Claude 는 'claude' 라는 보통 계정으로 커밋한다 (봇으로 표시되지 않고 내 이름도 적히지 않는다)
const AGENTS = new Set(['claude'])
const isMine = (c: GithubCommit, me: string) =>
  c.login == null || c.bot || c.login.toLowerCase() === me.toLowerCase() || AGENTS.has(c.login.toLowerCase())

// ── 이 컴퓨터의 대화 기록과 겹치는 것 ──

type Span = { start: number; end: number }

// 원격 주소에서 'owner/name' — github.com 이 아니면 null
export function githubRepo(url: string): string | null {
  const m = /(?:^|[/@.])github\.com(?:-[\w.-]+)?(?::\d+)?[:/]+([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(url.trim())
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null
}

// 이 프로젝트가 그 저장소의 것인가. repos: 작업 폴더의 원격 저장소들.
// 하나도 모르면 (지운 worktree 등) 기록 폴더 이름('C--Users-me-code-mars')에 저장소 이름이 들었는지 본다
function isSameRepo(p: ProjectActivity, repo: string, repos: string[]): boolean {
  if (repos.length) return repos.includes(repo.toLowerCase())
  const dashed = (s: string) => `-${s.replace(/[^\p{L}\p{N}]+/gu, '-')}-`.toLowerCase()
  return dashed(p.folder).includes(dashed(repo.split('/')[1]))
}

// 그 저장소에서 Claude Code 로 일한 시간 — 확정·무시했거나 짧거나 아직 진행 중인 것도 모두.
// 작업을 마치고 바로 올린 커밋도 같은 일이므로 끝에 GAP_MS 만큼 여유를 둔다
function localSpans(projects: ProjectActivity[], repo: string, reposOf: (p: ProjectActivity) => string[]): Span[] {
  return projects
    .filter(p => isSameRepo(p, repo, reposOf(p)))
    .flatMap(p => buildRuns(p).map(r => ({ start: r.start, end: r.end + GAP_MS })))
}

// ── 구간 묶기 ──

type Point = { t: number; id: string; pull: GithubPull }

const dayStart = (t: number) => new Date(t).setHours(0, 0, 0, 0)

function buildRepo(pulls: GithubPull[], me: string, now: number, handled: Record<string, unknown>, spans: Span[]): GithubSegment[] {
  const repo = pulls[0].repo
  const label = repo.split('/')[1]
  const seen = new Set<string>()
  const points: Point[] = []
  const done: Span[] = [...spans]  // 새 구간이 넘어가면 안 되는 시간 — 대화 기록에 있는 것과 이미 처리한 것
  // 쌓아 올린 PR 에는 앞 PR 의 커밋도 들어 있다 — 먼저 연 PR 의 것으로 한 번만 센다
  for (const pull of [...pulls].sort((a, b) => a.number - b.number)) {
    for (const c of pull.commits) {
      // main 을 합친 커밋은 버튼 한 번이라 작업 시간을 말해 주지 않는다
      if (c.merge || c.t > now || seen.has(c.sha) || !isMine(c, me)) continue
      seen.add(c.sha)
      const id = `${ID_PREFIX}${repo}@${c.t}`
      if (handled[id]) done.push({ start: c.t, end: c.t })
      else if (!spans.some(s => s.start <= c.t && c.t <= s.end)) points.push({ t: c.t, id, pull })
    }
  }
  points.sort((a, b) => a.t - b.t)

  // t 앞에서 이미 다룬 시간의 끝
  const floor = (t: number) => Math.max(dayStart(t), ...done.filter(s => s.start <= t).map(s => s.end))
  const groups: Point[][] = []
  for (const p of points) {
    const last = groups[groups.length - 1]
    const prev = last?.[last.length - 1].t
    if (prev != null && p.t - prev <= COMMIT_GAP_MS && floor(p.t) <= prev) last.push(p)
    else groups.push([p])
  }

  const out: GithubSegment[] = []
  for (const g of groups) {
    const first = g[0].t
    const startMs = Math.max(first - LEAD_MS, floor(first))
    // PR 을 연 시각은 구간을 늘리기만 한다 — 커밋 없이 PR 만 연 때는 일한 시간으로 치지 않는다
    const last = g[g.length - 1].t
    const opened = pulls.map(p => p.createdMs).filter(t => t > last && t <= now && t - last <= GAP_MS && localDay(t) === localDay(last) && floor(t) <= last)
    const endMs = Math.max(last, ...opened)
    // 아직 이어지고 있을 수 있는 것, 너무 짧은 것은 내지 않는다
    if (now - endMs < COMMIT_GAP_MS || endMs - startMs < MIN_SEGMENT_MS) continue
    const names: NamedPart[] = []
    for (const { pull } of g) {
      const name = pull.title.replace(/\s+/g, ' ').trim() || label
      const url = `https://github.com/${repo}/pull/${pull.number}`
      const same = names.find(n => n.url === url)
      if (same) same.prompts++
      else names.push({ name, project: label, prompts: 1, url })
    }
    out.push({
      id: [...new Set(g.map(p => p.id))].join('+'),
      label, date: localDay(startMs), start: localHM(startMs), end: localHMCeil(endMs), startMs, endMs, names,
    })
  }
  return out
}

// 확정·무시하지 않았고 이 컴퓨터의 대화 기록에도 없는 구간들 — 저장소마다 따로
export function githubSegments(
  pulls: GithubPull[], me: string, now: number, handled: Record<string, unknown>,
  projects: ProjectActivity[], reposOf: (p: ProjectActivity) => string[],
): GithubSegment[] {
  const byRepo = new Map<string, GithubPull[]>()
  for (const p of pulls) byRepo.set(p.repo, [...(byRepo.get(p.repo) ?? []), p])
  return [...byRepo].flatMap(([repo, ps]) => buildRepo(ps, me, now, handled, localSpans(projects, repo, reposOf)))
}
