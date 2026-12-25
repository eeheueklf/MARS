import { parseOccurrence } from '../../../shared/repeat'
import { type Todo, withDate, patchTodo } from '../types/todo'
import { type Removed, pickRemoved } from '../utils/restore'

// 할 일 목록을 고르고 바꾸는 순수 함수 — useTodos 가 쓴다 (React 없이 test/ 에서 바로 시험).
// 바꾸는 함수는 새 목록을 돌려주고, 바꿀 것이 없으면 받은 목록을 그대로 돌려준다 (그러면 저장하지 않는다).

export interface AddOptions {
  repeat?: 'daily'
  parentId?: string
}

// ── 목록에 보일 것 고르기 ──
// 시간을 잡은 할 일은 일정으로 본다 — 캘린더 시간표에서만 보이고 할 일 목록(오늘·예정)에는 안 띄운다

// 오늘 할 일 — 매일 반복(오늘 했는지를 done 으로) → 오늘 날짜의 할 일
export function todayTodos(all: Todo[], today: string): Todo[] {
  return [
    ...all
      .filter(t => t.kind !== 'event' && t.repeat === 'daily')
      .map(t => ({ ...t, done: t.completedDates?.includes(today) ?? false })),
    ...all.filter(t => t.kind !== 'event' && !t.repeat && !t.start && t.date === today),
  ]
}

// 오늘 할 일을 끝낸 비율 0~1 (없으면 0) — 목록에 보이는 줄을 센다. 부모를 끝냈으면 남은 하위 할 일도 끝낸 것으로 본다
export function doneShare(todayTodos: Todo[]): number {
  const rootDone = new Map(todayTodos.filter(t => !t.parentId).map(t => [t.id, t.done]))
  const rows = todayTodos.filter(t => !t.parentId || rootDone.has(t.parentId))
  return rows.length && rows.filter(t => t.done || (t.parentId && rootDone.get(t.parentId))).length / rows.length
}

// 지난 며칠 사이 못 끝낸 할 일 (가까운 날부터) — 더 오래된 것은 쌓이기만 하니 부르지 않는다. 하위 할 일은 부모를 따라간다
export const OVERDUE_DAYS = 7
export function overdueTodos(all: Todo[], today: string, from: string): Todo[] {
  return all
    .filter(t => t.kind !== 'event' && !t.repeat && !t.start && !t.parentId && !t.done && !!t.date && t.date < today && t.date >= from)
    .sort((a, b) => b.date!.localeCompare(a.date!))
}

// 오늘 뒤로 잡아 둔 안 끝낸 할 일
export function scheduledTodos(all: Todo[], today: string): Todo[] {
  return all.filter(t => t.kind !== 'event' && !t.repeat && !t.start && !!t.date && t.date > today && !t.done)
}

// 다가오는 종일 일정 (가까운 날부터) — 시간 잡힌 일정은 캘린더 시간표에서만 보인다
// 날마다·평일마다 되풀이하는 것은 가장 가까운 하나만 — 목록이 그것으로 가득 차지 않게
export function upcomingEvents(all: Todo[], today: string): Todo[] {
  const seen = new Set<string>()
  return all
    .filter(t => t.kind === 'event' && !t.start && !!t.date && t.date > today)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
    .filter(t => {
      if (t.every !== 'day' && t.every !== 'weekday') return true
      const series = parseOccurrence(t.id)?.id ?? t.id
      return !seen.has(series) && !!seen.add(series)
    })
}

// 부모 id → 하위 할 일들
export function childrenByParent(all: Todo[]): Map<string, Todo[]> {
  const map = new Map<string, Todo[]>()
  for (const t of all) {
    if (!t.parentId) continue
    const arr = map.get(t.parentId)
    if (arr) arr.push(t)
    else map.set(t.parentId, [t])
  }
  return map
}

// ── 바꾸기 ──

// 새 할 일 — 하위 할 일은 부모의 날짜를 따르고, 매일 반복은 날짜가 없고, 그 밖에는 오늘
export function addTodo(all: Todo[], id: string, text: string, today: string, options?: AddOptions): Todo[] {
  const base = { id, text, done: false }
  if (options?.parentId) {
    const parent = all.find(t => t.id === options.parentId)
    return [...all, { ...base, parentId: options.parentId, ...(parent?.date ? { date: parent.date } : {}) }]
  }
  return [...all, options?.repeat === 'daily' ? { ...base, repeat: 'daily', completedDates: [] } : { ...base, date: today }]
}

// 체크 — 매일 반복은 오늘 날짜를 넣고 뺀다
export function toggleTodo(all: Todo[], id: string, today: string): Todo[] {
  return all.map(t => {
    if (t.id !== id) return t
    if (t.repeat === 'daily') {
      const dates = t.completedDates ?? []
      return { ...t, completedDates: dates.includes(today) ? dates.filter(d => d !== today) : [...dates, today] }
    }
    return { ...t, done: !t.done }
  })
}

// 복제 — 반복은 떼고 그 하나만. 할 일은 안 끝낸 것으로, 하위 할 일도 함께 만든다. 확정한 코딩 작업의 기록(work)은 두 번 세지 않게 뺀다
export function copyTodo(all: Todo[], item: Todo | undefined, patch: Partial<Todo>, newId: () => string): Todo[] {
  if (!item) return []
  const { every: _, until: _u, skip: _s, work: _w, ...plain } = item
  const made = patchTodo({ ...plain, id: newId(), done: false }, patch)
  return [made, ...all.filter(t => t.parentId === item.id).map(c => ({ ...c, id: newId(), parentId: made.id, date: made.date, done: false }))]
}

// 지우기 — 하위 할 일도 같이
const goesWith = (id: string) => (t: Todo) => t.id === id || t.parentId === id
export function removeTodo(all: Todo[], id: string): Todo[] {
  return all.filter(t => !goesWith(id)(t))
}
// 지울 때 함께 없어지는 것들 — 되돌릴 때 쓴다
export const removedWith = (all: Todo[], id: string): Removed<Todo>[] => pickRemoved(all, goesWith(id))

// 여러 필드 수정 — undefined 로 준 필드는 지운다 (캘린더의 시간·색·종일 전환, 끌어다 놓기).
// 할 일의 날짜가 바뀌면 하위 할 일도 같은 날로 (moveToDate 와 같은 규칙)
export function patchTodoIn(all: Todo[], id: string, patch: Partial<Todo>): Todo[] {
  const target = all.find(t => t.id === id)
  const moveChildren = !!patch.date && target?.kind !== 'event'
  return all.map(t => {
    if (t.id === id) return patchTodo(t, patch)
    if (moveChildren && t.parentId === id) return withDate(t, patch.date!)
    return t
  })
}

// 다른 날로 — 하위 할 일과 함께
export function moveToDate(all: Todo[], id: string, date: string): Todo[] {
  return all.map(t => t.id === id || t.parentId === id ? withDate(t, date) : t)
}

// 목록에서 끌어 순서 바꾸기 — dragId 를 targetId 의 앞·뒤로.
// - 하위 할 일은 같은 부모 안에서만 옮긴다.
// - 부모는 하위 할 일들과 한 덩어리로 옮기고, 놓는 곳의 날짜가 다르면 그 날짜로 바꾼다.
// - 매일 반복 할 일은 날짜 개념이 달라 다른 것과 섞지 않는다.
export function moveTodo(all: Todo[], dragId: string, targetId: string, position: 'before' | 'after'): Todo[] {
  if (dragId === targetId) return all
  const dragItem = all.find(t => t.id === dragId)
  const targetItem = all.find(t => t.id === targetId)
  if (!dragItem || !targetItem) return all

  if (dragItem.parentId) {
    if (targetItem.parentId !== dragItem.parentId) return all
    const filtered = all.filter(t => t.id !== dragId)
    const targetIdx = filtered.findIndex(t => t.id === targetId)
    if (targetIdx < 0) return all
    const insertIdx = position === 'before' ? targetIdx : targetIdx + 1
    return [...filtered.slice(0, insertIdx), dragItem, ...filtered.slice(insertIdx)]
  }

  if (targetItem.parentId) return all
  if ((dragItem.repeat === 'daily') !== (targetItem.repeat === 'daily')) return all

  const needsConvert = !dragItem.repeat && !targetItem.repeat && dragItem.date !== targetItem.date
  const convert = (t: Todo): Todo => needsConvert ? withDate(t, targetItem.date!) : t

  const blockIds = new Set<string>([dragId, ...all.filter(t => t.parentId === dragId).map(c => c.id)])
  const dragBlock = all.filter(t => blockIds.has(t.id)).map(convert)
  const remaining = all.filter(t => !blockIds.has(t.id))

  const targetIdx = remaining.findIndex(t => t.id === targetId)
  if (targetIdx < 0) return all

  // 뒤에 놓을 때는 놓는 곳의 하위 할 일들 다음에
  let insertIdx = targetIdx
  if (position === 'after') {
    let lastIdx = targetIdx
    for (let i = targetIdx + 1; i < remaining.length; i++) {
      if (remaining[i].parentId === targetId) lastIdx = i
      else break
    }
    insertIdx = lastIdx + 1
  }
  return [...remaining.slice(0, insertIdx), ...dragBlock, ...remaining.slice(insertIdx)]
}
