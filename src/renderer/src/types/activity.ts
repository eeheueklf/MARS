import type { Todo } from './todo'
import type { ActivityProposal } from '../../../shared/claude'

// 시간표에 같이 그릴 때 쓰는 임시 할 일 id 의 머리
export const PROPOSAL_ID_PREFIX = '__proposal__:'

// ── 제안과 같은 일인 할 일 찾기 ──

const NAME_MATCH = 0.5  // 짧은 쪽 글자 쌍의 이만큼이 겹치면 같은 이름으로 본다

const minutes = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0) }

// 글자 두 개씩 묶은 것 — 띄어쓰기·기호·대소문자는 무시한다 (조사가 붙어도 겹치게)
function pairs(text: string): Set<string> {
  const s = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  const out = new Set<string>()
  for (let i = 0; i + 2 <= s.length; i++) out.add(s.slice(i, i + 2))
  return out
}

// 할 일 이름이 제안의 이름·프로젝트와 얼마나 겹치나 (0–1). 두 쌍도 안 겹치면 우연으로 보고 0
function nameScore(text: string, p: ActivityProposal): number {
  const a = pairs(text)
  const b = new Set([...pairs(p.name), ...pairs(p.project)])
  let shared = 0
  for (const g of a) if (b.has(g)) shared++
  return shared < 2 ? 0 : shared / Math.min(a.size, b.size)
}

// 제안과 같은 일로 보이는, 그 날의 아직 안 끝낸 할 일. 확정하면 새 블록을 만드는 대신 이 할 일을 완료로 바꾼다.
// - 시간을 잡아 둔 할 일: 제안 구간의 절반 넘게 겹치면 (많이 겹칠수록 먼저)
// - 시간이 없는 할 일: 이름이 제안의 이름·프로젝트와 겹치면
// 일정, 매일 반복, 건너뛴 것, 하위 할 일을 가진 것은 보지 않는다.
export function matchTodo(p: ActivityProposal, todos: Todo[]): Todo | undefined {
  const s = minutes(p.start)
  const e = minutes(p.end)
  const parents = new Set(todos.map(t => t.parentId))
  let best: Todo | undefined
  let bestScore = 0
  for (const t of todos) {
    if (t.kind === 'event' || t.repeat || t.done || t.skipped || t.date !== p.date || parents.has(t.id)) continue
    let score = 0
    if (t.start && t.end) {
      const overlap = Math.min(e, minutes(t.end)) - Math.max(s, minutes(t.start))
      if (overlap >= (e - s) / 2) score = 1 + overlap / Math.max(1, e - s)  // 시간이 맞는 쪽이 이름만 맞는 쪽보다 먼저
    } else if (!t.start) {
      const name = nameScore(t.text, p)
      if (name >= NAME_MATCH) score = name
    }
    if (score > bestScore) { best = t; bestScore = score }
  }
  return best
}
