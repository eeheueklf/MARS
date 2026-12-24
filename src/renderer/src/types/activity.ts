import type { ActivityProposal } from '../../../shared/claude'

// 시간표에 같이 그릴 때 쓰는 임시 할 일 id 의 머리
export const PROPOSAL_ID_PREFIX = '__proposal__:'

// 제안의 이름들을 프로젝트별로 묶는다 — 프로젝트는 처음 나온 순, 이름은 나온 순
type Work = { name: string; url?: string }
export function groupParts(parts: ActivityProposal['parts']): { project: string; works: Work[] }[] {
  const out: { project: string; works: Work[] }[] = []
  for (const { project, ...work } of parts) {
    const g = out.find(x => x.project === project)
    if (g) g.works.push(work)
    else out.push({ project, works: [work] })
  }
  return out
}

// 시간순으로 늘어놓은 제안 (날짜, 시작 시각 순)
export function sortProposals(ps: ActivityProposal[]): ActivityProposal[] {
  return [...ps].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))
}

// 시간순 목록에서 지금 보는 제안의 앞(-1)·뒤(1) 제안. 끝이면 없다.
// 보는 제안이 없으면 '이전'은 가장 최근 것, '다음'은 가장 오래된 것부터
export function stepProposal(sorted: ActivityProposal[], currentId: string | undefined, dir: 1 | -1): ActivityProposal | undefined {
  const i = sorted.findIndex(p => p.id === currentId)
  if (i < 0) return dir < 0 ? sorted[sorted.length - 1] : sorted[0]
  return sorted[i + dir]
}

// 시간순 목록에서 제안들(이어져 있는 하나 이상 — 제안 하나, 또는 한 날의 제안 모두)을 처리한 뒤 열 제안.
// 처리한 것 바로 다음 것, 없으면 바로 앞 것. 남은 게 없으면 없다
export function nextAfter(sorted: ActivityProposal[], ids: string[]): ActivityProposal | undefined {
  const gone = new Set(ids)
  const at = sorted.map((p, i) => gone.has(p.id) ? i : -1).filter(i => i >= 0)
  if (!at.length) return undefined
  return sorted.slice(at[at.length - 1] + 1).find(p => !gone.has(p.id))
    ?? sorted.slice(0, at[0]).reverse().find(p => !gone.has(p.id))
}
