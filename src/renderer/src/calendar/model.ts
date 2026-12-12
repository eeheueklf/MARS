import { colorKey, type Todo } from '../types/todo'
import { L } from '../i18n'
import { parseTime, formatMinutes, addDays, daysBetween, weekStartStr, localDateStr } from '../utils/date'
import type { WeekStartDay } from '../../../shared/settings'
import { layoutDay, type Placed } from './layout'

export const DAY_MINUTES = 24 * 60
export const DEFAULT_DURATION = 60
export const DRAFT_ID = '__draft__'
export const GAP_ID = '__gap__'  // 종일 칸의 빈 자리 — 여러 날 일정의 높이를 맞추려고 끼워 넣는 것 (그리지 않는다)
// 요일 머리글 — 한 주 시작 요일부터 ({ dow: getDay() 값, label })
export function weekdayHeads(start: WeekStartDay): { dow: number; label: string }[] {
  return Array.from({ length: 7 }, (_, i) => (start + i) % 7).map(dow => ({ dow, label: L.date.weekdays[dow] }))
}

// 제목을 입력받는 중인 새 일정 (start 가 없으면 종일)
export interface Draft {
  date: string
  start?: number
  end?: number
  color?: string  // 막대에서 골라 둔 색 (없으면 첫 색)
}

export interface TimedEvent extends Placed {
  todo: Todo
}

export interface DayData {
  allDay: Todo[]      // 종일 일정 → 시간 없는 할 일 순
  timed: TimedEvent[] // 시간 일정·시간 잡은 할 일, 시작 시각 순
}

// 할 일 목록에서 끌어 놓은 곳 — start: 분(시간표), null(종일 줄 = 시간 빼기), 없음(월 칸 = 시간 유지)
export interface DropTarget {
  date: string
  start?: number | null
}

export function timeRange(start: number, end: number): string {
  return `${shortTime(start)} – ${shortTime(end)}`
}

export function shortTime(m: number): string {
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

// 새 일정을 실제 일정처럼 그리기 위한 임시 항목
export function withDraft(todos: Todo[], draft: Draft | null): Todo[] {
  if (!draft) return todos
  const ghost: Todo = {
    id: DRAFT_ID, text: '', done: false, kind: 'event', date: draft.date,
    ...(draft.color ? { color: draft.color } : {}),
    ...(draft.start != null ? { start: formatMinutes(draft.start), end: formatMinutes(draft.end!) } : {}),
  }
  return [...todos, ghost]
}

// start 가 없는 일정, 그리고 날짜가 정해진 할 일은 종일 칸에 놓는다
export function buildDays(todos: Todo[], days: string[]): Record<string, DayData> {
  const out: Record<string, DayData> = {}
  for (const d of days) out[d] = { allDay: [], timed: [] }
  const timedByDay: Record<string, Array<{ id: string; start: number; end: number; todo: Todo }>> = {}
  const first = days[0]
  const lastDay = days[days.length - 1]

  for (const t of todos) {
    if (!t.date) continue
    const isEvent = t.kind === 'event'
    // 매일 반복·하위 할 일은 캘린더에 그리지 않는다
    if (!isEvent && (t.repeat || t.parentId)) continue
    if (t.start) {
      // 시간 일정, 그리고 시간을 잡아 둔 할 일(타임 블로킹)
      if (!out[t.date]) continue
      const start = parseTime(t.start)
      let end = t.end ? parseTime(t.end) : start + DEFAULT_DURATION
      // 자정을 넘기는 일정은 그날 끝까지만 그린다
      if (end <= start || end > DAY_MINUTES) end = DAY_MINUTES
      ;(timedByDay[t.date] ??= []).push({ id: t.id, start, end, todo: t })
    } else if (isEvent) {
      const last = t.endDate && t.endDate > t.date ? t.endDate : t.date
      if (last < first || t.date > lastDay) continue
      for (let d = t.date < first ? first : t.date; d <= last && d <= lastDay; d = addDays(d, 1)) {
        out[d].allDay.push(t)
      }
    } else if (out[t.date]) {
      out[t.date].allDay.push(t)
    }
  }

  for (const [d, items] of Object.entries(timedByDay)) {
    const byId = new Map(items.map(i => [i.id, i.todo]))
    out[d].timed = layoutDay(items)
      .map(p => ({ ...p, todo: byId.get(p.id)! }))
      .sort((a, b) => a.start - b.start || a.col - b.col)
  }
  // 종일 일정 → 할 일 순. 여러 날 일정은 한 줄(주) 안에서 날마다 같은 높이에 오게 자리를 정해 둔다 (칩을 이어 붙여 그리므로)
  const rowLen = days.length > 7 ? 7 : days.length
  for (let r = 0; r < days.length; r += rowLen) placeAllDay(out, days.slice(r, r + rowLen))
  return out
}

// 한 줄에 놓이는 날들의 종일 칸을 정리한다.
// 여러 날 일정마다 그 줄에서 쓸 높이(위에서 몇 번째)를 정하고 — 일찍 시작하고 긴 것부터, 비어 있는 가장 위 —
// 날마다 그 높이에 놓는다. 그 위가 비면 하루짜리 일정으로 메우고, 메울 것이 없으면 빈 자리(GAP)를 둔다.
function placeAllDay(out: Record<string, DayData>, row: string[]): void {
  const lane = new Map<string, number>()
  const taken = new Map<string, Set<number>>(row.map(d => [d, new Set<number>()]))
  const spans = [...new Map(row.flatMap(d => out[d].allDay.filter(isMultiDay).map(t => [t.id, t] as const))).values()]
    .sort((a, b) => a.date!.localeCompare(b.date!) || b.endDate!.localeCompare(a.endDate!))
  for (const t of spans) {
    const on = row.filter(d => d >= t.date! && d <= t.endDate!)
    let n = 0
    while (on.some(d => taken.get(d)!.has(n))) n++
    lane.set(t.id, n)
    for (const d of on) taken.get(d)!.add(n)
  }
  for (const d of row) {
    const all = out[d].allDay
    const multi = all.filter(isMultiDay)
    const singles = all.filter(t => t.kind === 'event' && !isMultiDay(t))
    const placed: Todo[] = []
    for (let n = 0; n <= Math.max(-1, ...multi.map(t => lane.get(t.id)!)); n++) {
      placed.push(multi.find(t => lane.get(t.id) === n) ?? singles.shift()
        ?? { id: `${GAP_ID}${d}-${n}`, text: '', done: false, kind: 'event', date: d })
    }
    out[d].allDay = [...placed, ...singles, ...all.filter(t => t.kind !== 'event')]
  }
}

// 종일 일정의 마지막 날 (하루짜리면 그날)
export const lastDayOf = (t: Todo): string | undefined => (t.endDate && t.date && t.endDate > t.date ? t.endDate : t.date)

// 종일 일정의 끝을 end 날짜로 늘리거나 줄인 것 — 시작일보다 앞으로는 줄지 않는다 (하루짜리가 된다)
export function stretchTo(t: Todo, end: string): Todo {
  const { endDate: _, ...rest } = t
  return t.date && end > t.date ? { ...rest, endDate: end } : rest
}

const isMultiDay = (t: Todo) => t.kind === 'event' && !t.start && !!t.date && !!t.endDate && t.endDate > t.date

// 여러 날 종일 일정의 칩이 앞날·뒷날 칩과 이어지나 — 이어지는 쪽은 모서리를 펴고 칸 끝까지 붙여 한 줄 막대처럼 그린다.
// 줄이 바뀌는 곳(주의 첫 날·마지막 날, 보이는 범위의 끝)에서는 끊는다: first/last 는 그 날이 줄의 처음·끝인지
export function chipJoin(t: Todo, day: string, first: boolean, last: boolean): { prev: boolean; next: boolean } {
  const multi = isMultiDay(t)
  return { prev: multi && !first && t.date! < day, next: multi && !last && t.endDate! > day }
}

// 여러 날 종일 일정의 칩이 그 줄에서 이어진 막대의 몇 번째 칸인지(k, 0부터)와 막대의 칸 수(n).
// 제목을 첫 칸에서 자르지 않고 막대 전체 너비에 걸쳐 적는 데 쓴다. rowFirst·rowLast 는 그 줄의 첫 날·마지막 날
export function chipRun(t: Todo, day: string, rowFirst: string, rowLast: string): { k: number; n: number } | undefined {
  if (!isMultiDay(t)) return undefined
  const from = t.date! < rowFirst ? rowFirst : t.date!
  const to = t.endDate! > rowLast ? rowLast : t.endDate!
  return { k: daysBetween(from, day), n: daysBetween(from, to) + 1 }
}

// 월 보기에 그릴 날짜들 — 첫 주 첫날부터 마지막 주 끝날까지 (시작 요일은 weekStartStr)
export function monthCells(anchor: string): string[] {
  const first = anchor.slice(0, 8) + '01'
  const d = new Date(first + 'T00:00:00')
  const lastOfMonth = localDateStr(new Date(d.getFullYear(), d.getMonth() + 1, 0))
  const cells: string[] = []
  for (let c = weekStartStr(first); c <= lastOfMonth || cells.length % 7 !== 0; c = addDays(c, 1)) cells.push(c)
  return cells
}

export function shiftMonth(anchor: string, n: number): string {
  const d = new Date(anchor + 'T00:00:00')
  return localDateStr(new Date(d.getFullYear(), d.getMonth() + n, 1))
}

// 연 보기의 날짜별 기록량 — 그날 잡힌 일정·할 일 수 (끝냈든 아니든). 여러 날 일정은 걸친 날마다 하나씩.
// 달력에 그리는 것만 센다 — 매일 반복(모든 날에 똑같이 더해질 뿐)과 하위 할 일은 빼고.
export function countByDate(todos: Todo[], color?: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const t of todos) {
    if (!t.date || t.repeat || t.parentId || (color && colorKey(t) !== color)) continue
    const last = t.kind === 'event' && t.endDate && t.endDate > t.date ? t.endDate : t.date
    for (let d = t.date; d <= last; d = addDays(d, 1)) out.set(d, (out.get(d) ?? 0) + 1)
  }
  return out
}

// 기록량 → 색 농도 단계 (0: 없음, 1~4) — 한 해에서 가장 많은 날을 4로 잡고 나눈다
export function heatLevel(n: number, max: number): number {
  return n <= 0 || max <= 0 ? 0 : Math.max(1, Math.ceil((n / max) * 4))
}

// 한 해 요약 — 일정·할 일 합계, 가장 바쁜 달('YYYY-MM')·날 (없으면 null)
export function yearSummary(counts: Map<string, number>, year: number): { total: number; busiestMonth: string | null; busiestDay: string | null } {
  const prefix = `${year}-`
  const byMonth = new Map<string, number>()
  let total = 0
  let busiestDay: string | null = null
  for (const [d, n] of counts) {
    if (!d.startsWith(prefix)) continue
    total += n
    byMonth.set(d.slice(0, 7), (byMonth.get(d.slice(0, 7)) ?? 0) + n)
    if (!busiestDay || n > counts.get(busiestDay)! || (n === counts.get(busiestDay) && d < busiestDay)) busiestDay = d
  }
  let busiestMonth: string | null = null
  for (const [m, n] of byMonth) {
    if (!busiestMonth || n > byMonth.get(busiestMonth)! || (n === byMonth.get(busiestMonth) && m < busiestMonth)) busiestMonth = m
  }
  return { total, busiestMonth, busiestDay }
}

// 한 해의 색별 시간 — 시간을 잡은 일정·블록의 길이(분)를 색(팔레트의 원래 색)마다, 일정과 할 일로 나눠 더한다. 합계가 많은 순, 같으면 팔레트 순.
// 색을 고르지 않은 것은 기본 색으로 센다 (일정은 첫 색, 할 일은 마지막 색). 종일 일정, 그리고 countByDate 처럼 매일 반복·하위 할 일은 뺀다.
export function minutesByColor(todos: Todo[], year: number, palette: readonly string[]): { color: string; event: number; task: number }[] {
  const prefix = `${year}-`
  const sums = new Map<string, { event: number; task: number }>()
  for (const t of todos) {
    if (!t.date?.startsWith(prefix) || !t.start || !t.end || t.repeat || t.parentId) continue
    const c = colorKey(t)
    const mins = parseTime(t.end) - parseTime(t.start)
    if (!c || mins <= 0) continue
    const sum = sums.get(c) ?? { event: 0, task: 0 }
    sum[t.kind === 'event' ? 'event' : 'task'] += mins
    sums.set(c, sum)
  }
  return palette.filter(c => sums.has(c)).map(c => ({ color: c, ...sums.get(c)! })).sort((a, b) => b.event + b.task - a.event - a.task)
}

// 하루의 목록 — 종일(일정 → 할 일) 다음 시간 순. time 은 'H:MM' 또는 종일이면 null.
// eventsAndBlocks: 시간 없는 할 일은 빼고 일정·시간 블록만 (사이드바 일정 목록)
export function dayItems(todos: Todo[], day: string, eventsAndBlocks = false): { todo: Todo; time: string | null }[] {
  const { allDay, timed } = buildDays(todos, [day])[day]
  return [
    ...allDay.filter(t => !eventsAndBlocks || t.kind === 'event').map(t => ({ todo: t, time: null })),
    ...timed.map(ev => ({ todo: ev.todo, time: shortTime(ev.start) })),
  ]
}
