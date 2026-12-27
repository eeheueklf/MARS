import type { WikiNode } from '../types/wiki'

// 최근에 고친 글부터 — 폴더는 빼고 count 개
export function recentDocs(nodes: WikiNode[], count: number): WikiNode[] {
  return nodes
    .filter(n => n.type === 'doc')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, count)
}
