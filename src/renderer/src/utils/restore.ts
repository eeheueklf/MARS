// 목록에서 지운 것을 원래 자리로 되돌리기 — 할 일·일정과 메모가 같이 쓴다 (순수 함수, test/ 에서 바로 시험)

// 지운 항목과 원래 자리 — after: 바로 앞에 있던 항목의 id (맨 앞이면 null)
export type Removed<T> = { item: T; index: number; after: string | null }

// 지울 것들을 자리와 함께 담아 둔다 (목록은 바꾸지 않는다)
export function pickRemoved<T extends { id: string }>(all: T[], gone: (item: T) => boolean): Removed<T>[] {
  return all.flatMap((item, index) => gone(item) ? [{ item, index, after: all[index - 1]?.id ?? null }] : [])
}

// 되돌리기 — 그 사이 목록이 바뀌었어도 앞에 있던 항목 뒤에 넣는다. 그 항목이 없어졌으면 원래 순번에
export function putBack<T extends { id: string }>(all: T[], removed: Removed<T>[]): T[] {
  return removed.reduce((list, { item, index, after }) => {
    if (list.some(x => x.id === item.id)) return list
    const prev = after === null ? -1 : list.findIndex(x => x.id === after)
    const at = after !== null && prev < 0 ? index : prev + 1
    return [...list.slice(0, at), item, ...list.slice(at)]
  }, all)
}

// before 에서 after 로 바뀐 것을 무르는 함수 — 바뀐 칸만 되돌리므로 그 사이 고친 다른 항목·다른 칸은 그대로 남는다.
// 달라진 것이 없으면 null
export function revert<T extends { id: string }>(before: T[], after: T[]): ((now: T[]) => T[]) | null {
  if (before === after) return null
  const then = new Map(before.map(t => [t.id, t]))
  const kept = new Set(after.map(t => t.id))
  const removed = pickRemoved(before, t => !kept.has(t.id))
  const added = new Set(after.filter(t => !then.has(t.id)).map(t => t.id))
  const changed = new Map<string, (t: T) => T>()
  for (const b of after) {
    const a = then.get(b.id)
    if (!a || a === b) continue
    const keys = ([...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof T)[]).filter(k => a[k] !== b[k])
    if (!keys.length) continue
    changed.set(b.id, t => {
      const next = { ...t }
      for (const k of keys) {
        if (k in a) next[k] = a[k]
        else delete next[k]
      }
      return next
    })
  }
  if (!removed.length && !added.size && !changed.size) return null
  return now => putBack(now.filter(t => !added.has(t.id)).map(t => changed.get(t.id)?.(t) ?? t), removed)
}
