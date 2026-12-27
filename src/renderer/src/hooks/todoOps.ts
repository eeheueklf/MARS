import { type Every, type Repeating, expandRepeats, nearestOccurrence, occurrenceId, parseOccurrence, setRepeat } from '../../../shared/repeat'
import { type Todo, type TodoRepeat, withDate, patchTodo } from '../types/todo'
import { type Removed, pickRemoved } from '../utils/restore'

// 할 일 목록을 고르고 바꾸는 순수 함수 — useTodos 가 쓴다 (React 없이 test/ 에서 바로 시험).
// 바꾸는 함수는 새 목록을 돌려주고, 바꿀 것이 없으면 받은 목록을 그대로 돌려준다 (그러면 저장하지 않는다).

export interface AddOptions {
  repeat?: TodoRepeat
  parentId?: string
  goal?: string    // 이을 로드맵 목표와, 한 번 하면 오르는 숫자
  amount?: number
}

// ── 할 일의 반복 ──

const DAILY: TodoRepeat = { every: 'day', from: '2000-01-01' }  // 예전의 매일 반복 — 시작한 날을 적지 않았다
export const repeatOf = (t: Todo): TodoRepeat | undefined => t.repeat === 'daily' ? DAILY : t.repeat
const asSeries = ({ every, days, from, until }: TodoRepeat): Repeating => ({ id: '', date: from, every, days, until })

// 이 주기로 start 나 그 뒤의 가장 가까운 고른 요일부터. 끝나는 날이 첫날보다 앞서면 첫날로 맞춘다 (setRepeat)
export function makeRepeat(every: Every, start: string, { days, until }: { days?: number[]; until?: string } = {}): TodoRepeat {
  const made = setRepeat<Repeating>([{ id: '', date: start, until }], '', every, '', days).all[0]
  return { every, from: made.date!, ...(made.days && { days: made.days }), ...(made.until && { until: made.until }) }
}

export const weekdaysOf = (r: TodoRepeat): number[] => r.days ?? [new Date(r.from + 'T00:00:00').getDay()]

export const isRepeatDay = (r: TodoRepeat, day: string): boolean => !r.ended && expandRepeats([asSeries(r)], day, day).length > 0

// 오늘이나 그 뒤의 다음 차례 — 끝났으면 없다
export function nextRepeatDay(r: TodoRepeat, today: string): string | undefined {
  const day = r.ended ? undefined : nearestOccurrence(asSeries(r), today)?.date
  return day && day >= today ? day : undefined
}

// 달력에 그릴 반복 할 일 — 한 날마다 끝낸 할 일 하나, 오늘 차례면 오늘 것도. 못 한 날과 앞으로 할 날은 없다.
// id 는 일정의 회차처럼 날짜를 붙인다
export function repeatDays(all: Todo[], today: string): Todo[] {
  return all.flatMap(t => {
    const rule = repeatOf(t)
    if (!rule || t.kind === 'event') return []
    const done = new Set(t.completedDates)
    const days = done.has(today) || !isRepeatDay(rule, today) ? [...done] : [...done, today]
    return days.map(date => ({ id: occurrenceId(t.id, date), text: t.text, done: done.has(date), date }))
  })
}

// 달력에 그린 그날 것을 고친다 — 체크는 그날만, 이름은 반복 할 일 전체. 나머지는 바꿀 수 없다
export function patchRepeatDay(all: Todo[], id: string, date: string, patch: Partial<Todo>): Todo[] {
  const target = all.find(t => t.id === id)
  if (!target) return all
  const renamed = patch.text !== undefined && patch.text !== target.text ? patchTodoIn(all, id, { text: patch.text }) : all
  const isDone = !!target.completedDates?.includes(date)
  return patch.done !== undefined && patch.done !== isDone ? toggleTodo(renamed, id, date) : renamed
}

// 반복 관리에 보일 것 — 다음 차례가 가까운 것부터. 끝나는 날이 지난 할 일은 고치거나 지울 수 있게 맨 뒤에 남기고, 지난 일정은 뺀다
export function repeatList(all: Todo[], today: string): { todos: { todo: Todo; rule: TodoRepeat; next?: string }[]; events: Todo[] } {
  const todos = all.flatMap(todo => {
    const rule = todo.kind !== 'event' && repeatOf(todo)
    return rule && !rule.ended ? [{ todo, rule, next: nextRepeatDay(rule, today) }] : []
  })
  const events = all.flatMap(t => {
    const next = t.kind === 'event' && t.every && nearestOccurrence(t, today)
    return next && next.date! >= today ? [next] : []
  })
  const byDay = (a = '9999', b = '9999') => a < b ? -1 : a > b ? 1 : 0
  return { todos: todos.sort((a, b) => byDay(a.next, b.next)), events: events.sort((a, b) => byDay(a.date, b.date)) }
}

// 지우기 — 앞으로의 반복만 멈추고 한 날의 기록은 남긴다. 한 날이 없으면 통째로 지운다
export function endRepeat(all: Todo[], id: string): Todo[] {
  return all.flatMap(t => {
    if (t.id !== id) return [t]
    return t.completedDates?.length ? [{ ...t, repeat: { ...repeatOf(t)!, ended: true } }] : []
  })
}

// ── 목록에 보일 것 고르기 ──
// 시간을 잡은 할 일은 일정으로 본다 — 캘린더 시간표에서만 보이고 할 일 목록(오늘·예정)에는 안 띄운다

// 오늘 할 일 — 오늘 차례인 반복 할 일(오늘 했는지를 done 으로) → 오늘 날짜의 할 일
export function todayTodos(all: Todo[], today: string): Todo[] {
  return [
    ...all
      .filter(t => t.kind !== 'event' && t.repeat && isRepeatDay(repeatOf(t)!, today))
      .map(t => ({ ...t, done: t.completedDates?.includes(today) ?? false })),
    ...all.filter(t => t.kind !== 'event' && !t.repeat && !t.start && t.date === today),
  ]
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
// 날마다·평일마다·여러 요일에 되풀이하는 것은 가장 가까운 하나만 — 목록이 그것으로 가득 차지 않게
export function upcomingEvents(all: Todo[], today: string): Todo[] {
  const seen = new Set<string>()
  return all
    .filter(t => t.kind === 'event' && !t.start && !!t.date && t.date > today)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
    .filter(t => {
      if (t.every !== 'day' && t.every !== 'weekday' && !t.days) return true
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

// 새 할 일 — 하위 할 일은 부모의 날짜를 따르고, 반복은 날짜가 없고, 그 밖에는 오늘
export function addTodo(all: Todo[], id: string, text: string, today: string, options?: AddOptions): Todo[] {
  const base = { id, text, done: false, ...(options?.goal ? { goal: options.goal, ...(options.amount ? { amount: options.amount } : {}) } : {}) }
  if (options?.parentId) {
    const parent = all.find(t => t.id === options.parentId)
    return [...all, { ...base, parentId: options.parentId, ...(parent?.date ? { date: parent.date } : {}) }]
  }
  return [...all, options?.repeat ? { ...base, repeat: options.repeat, completedDates: [] } : { ...base, date: today }]
}

// 체크 — 반복 할 일은 그날(day) 날짜를 넣고 뺀다. 지운 반복은 한 날이 하나도 안 남으면 없앤다
export function toggleTodo(all: Todo[], id: string, day: string): Todo[] {
  return all.flatMap(t => {
    if (t.id !== id) return [t]
    if (!t.repeat) return [{ ...t, done: !t.done }]
    const dates = t.completedDates ?? []
    const completedDates = dates.includes(day) ? dates.filter(d => d !== day) : [...dates, day]
    return repeatOf(t)!.ended && !completedDates.length ? [] : [{ ...t, completedDates }]
  })
}

// 복제 — 반복은 떼고 그 하나만. 할 일은 안 끝낸 것으로, 하위 할 일도 함께 만든다. 확정한 코딩 작업의 기록(work)은 두 번 세지 않게 뺀다
export function copyTodo(all: Todo[], item: Todo | undefined, patch: Partial<Todo>, newId: () => string): Todo[] {
  if (!item) return []
  const { every: _, days: _d, until: _u, skip: _s, work: _w, ...plain } = item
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
// - 반복 할 일은 날짜 개념이 달라 다른 것과 섞지 않는다.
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
  if (!dragItem.repeat !== !targetItem.repeat) return all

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
