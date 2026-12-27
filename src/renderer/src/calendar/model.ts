import { colorKey, type Todo, TASK_COLOR } from '../types/todo'
import { L } from '../i18n'
import { formatShortDate, parseTime, formatMinutes, addDays, daysBetween, weekStartStr, localDateStr } from '../utils/date'
import type { WeekStartDay } from '../../../shared/settings'
import type { ReviewSpan } from '../../../shared/i18n'
import { type Every, nearestOccurrence } from '../../../shared/repeat'
import { layoutDay, slotEnd, type Placed } from './layout'

export const DAY_MINUTES = 24 * 60
export const DEFAULT_DURATION = 60
export const DRAFT_ID = '__draft__'
export const GAP_ID = '__gap__'  // 종일 칸의 빈 자리 — 여러 날 일정의 높이를 맞추려고 끼워 넣는 것 (그리지 않는다)
// 요일 머리글 — 한 주 시작 요일부터 ({ dow: getDay() 값, label })
export function weekdayHeads(start: WeekStartDay): { dow: number; label: string }[] {
  return Array.from({ length: 7 }, (_, i) => (start + i) % 7).map(dow => ({ dow, label: L.date.weekdays[dow] }))
}

// 반복 주기의 이름 — 여러 요일이면 그 요일들을 월요일부터 적는다
// short: '매주' 를 빼고 요일만
export function repeatLabel(every: Every, days?: number[], short = false): string {
  if (every !== 'week' || !days) return L.repeat.every[every]
  if (days.length === 7) return L.repeat.every.day
  const names = weekdayHeads(1).filter(w => days.includes(w.dow)).map(w => w.label)
  return short ? L.repeat.dayList(names) : L.repeat.onDays(names)
}

// 언제 반복하는지 한 줄로 — '매주 수', '매월 25일', '매일 · 12월 31일 (목)까지'
export function repeatDetail(every: Every, date: string, days?: number[], until?: string): string {
  const d = new Date(date + 'T00:00:00')
  const when = every === 'week' ? repeatLabel(every, days ?? [d.getDay()])
    : every === 'biweek' ? L.repeat.biweekOn(L.date.weekdays[d.getDay()])
    : every === 'month' ? L.repeat.monthOn(d.getDate())
    : every === 'year' ? L.repeat.yearOn(L.date.monthDay(d))
    : L.repeat.every[every]
  return until ? `${when} · ${L.repeat.untilDay(formatShortDate(until))}` : when
}

// 제목을 입력받는 중인 새 일정 (start 가 없으면 종일)
export interface Draft {
  date: string
  start?: number
  end?: number
  color?: string  // 막대에서 골라 둔 색 (없으면 둘째 색)
}

// 시간표의 한 조각. 자정을 넘기는 일정은 시작한 날의 조각(more)과 다음 날의 조각(tail)으로 나뉜다 —
// start·end 는 그 날 안에서 그릴 범위, from·to 는 일정 전체 (시작한 날 0시부터 센 분, to 는 1440 을 넘을 수 있다)
export interface TimedEvent extends Placed {
  todo: Todo
  from: number
  to: number
  tail?: boolean  // 앞날에서 이어진 조각
  more?: boolean  // 다음 날로 이어지는 조각
}

export interface DayData {
  allDay: Todo[]      // 종일 일정 → 시간 없는 할 일 순
  timed: TimedEvent[] // 시간 일정·시간 잡은 할 일, 시작 시각 순
}

// 방금 자리를 잡은 일정들 — n 은 잡을 때마다 하나씩 는다 (같은 블록을 잇달아 옮겨도 다시 움직이게)
export interface Landed {
  ids: string[]
  n: number
}
export const landClass = (landed: Landed, id: string) => landed.ids.includes(id) ? ` land-${landed.n % 2}` : ''

// 할 일 목록에서 끌어 놓은 곳 — start: 분(시간표), null(종일 줄 = 시간 빼기), 없음(월 칸 = 시간 유지)
export interface DropTarget {
  date: string
  start?: number | null
}

export function timeRange(start: number, end: number): string {
  return `${shortTime(start)} – ${shortTime(end)}`
}

export function shortTime(m: number): string {
  if (m > DAY_MINUTES) m -= DAY_MINUTES  // 다음 날로 넘어간 시각
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

// 시간을 잡은 항목의 범위 (분, 그날 0시부터). 끝이 시작보다 이르면 다음 날에 끝나는 것 — end 가 1440 을 넘는다 (길이는 24시간 미만).
// 끝이 없으면 1시간 (자정까지만), 끝이 시작과 같으면 그날 끝까지
export function timeSpan(t: { start: string; end?: string }): { start: number; end: number } {
  const start = parseTime(t.start)
  if (!t.end) return { start, end: Math.min(start + DEFAULT_DURATION, DAY_MINUTES) }
  const end = parseTime(t.end)
  if (end < start) return { start, end: end + DAY_MINUTES }
  return { start, end: end === start || end > DAY_MINUTES ? DAY_MINUTES : end }
}

// timeSpan 의 끝(분) → 저장할 'HH:MM' — 자정을 넘긴 끝은 다음 날 시각으로 (자정에 딱 끝나면 '24:00')
export const endTime = (end: number): string => formatMinutes(end > DAY_MINUTES ? end - DAY_MINUTES : end)

// 손으로 적은 시각 → 분. '9', '930', '9:30', '0930', '24:00' 을 읽는다 (읽을 수 없으면 null)
export function readTime(text: string): number | null {
  const m = /^(\d{1,2})(?:\s*[:.\s]\s*(\d{2})|(\d{2}))?$/.exec(text.trim())
  if (!m) return null
  const min = Number(m[2] ?? m[3] ?? 0)
  const at = Number(m[1]) * 60 + min
  return min < 60 && at <= DAY_MINUTES ? at : null
}

// 시각을 5분 단위로 하나 옮긴다 — 5분에 맞지 않던 시각은 먼저 가까운 단위로 (10:03 에서 올리면 10:05)
export function stepTime(at: number, dir: 1 | -1): number {
  return Math.max(0, dir > 0 ? Math.floor(at / 5) * 5 + 5 : Math.ceil(at / 5) * 5 - 5)
}

// 시작을 바꾼다 — 길이는 그대로 (하루를 꽉 채운 것은 그날 끝까지)
export function moveStart(span: { start: number; end: number }, start: number): { start: string; end: string } {
  const dur = span.end - span.start
  return { start: formatMinutes(start), end: dur >= DAY_MINUTES ? '24:00' : endTime(start + dur) }
}

// 끝을 바꾼다 — 시작보다 이르면 다음 날에 끝나는 것. 시작과 같으면 길이가 없으니 null
export function withEnd(start: number, end: number): { start: string; end: string } | null {
  if (end === start && start !== 0) return null
  return { start: formatMinutes(start), end: end === 0 ? '24:00' : endTime(end) }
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

// start 가 없는 일정, 그리고 날짜가 정해진 할 일은 종일 칸에 놓는다.
// unfolded: 아래에 하위 항목을 펼쳐 그리는 일정 — 여러 날 일정의 높이가 날마다 어긋나지 않게 그 아래에 놓는다
export function buildDays(todos: Todo[], days: string[], unfolded: (t: Todo) => boolean = () => false): Record<string, DayData> {
  const out: Record<string, DayData> = {}
  for (const d of days) out[d] = { allDay: [], timed: [] }
  const timedByDate: Record<string, Array<Pick<TimedEvent, 'id' | 'todo' | 'from' | 'to'>>> = {}  // 시작한 날별 (보이는 범위 밖도)
  const overnight = new Set<string>()  // 자정을 넘기는 일정이 시작하는 날
  const first = days[0]
  const lastDay = days[days.length - 1]

  for (const t of todos) {
    if (!t.date) continue
    const isEvent = t.kind === 'event'
    // 반복 할 일은 한 날의 것(todoOps 의 repeatDays)만 그리고, 하위 할 일은 그리지 않는다
    if (!isEvent && (t.repeat || t.parentId)) continue
    if (t.start) {
      // 시간 일정, 그리고 시간을 잡아 둔 할 일(타임 블로킹)
      const { start, end } = timeSpan({ start: t.start, end: t.end })
      ;(timedByDate[t.date] ??= []).push({ id: t.id, todo: t, from: start, to: end })
      if (end > DAY_MINUTES) overnight.add(t.date)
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

  // 겹치는 일정의 자리(열)는 날마다 따로 정하되, 자정을 넘기는 일정이 있으면 그 이웃 날과 한 줄로 놓고 정한다 —
  // 넘어간 조각이 앞날 조각과 같은 열·같은 폭을 쓰도록. 보이는 범위 밖의 이웃 날도 같이 본다 (어느 날을 그리든 자리가 같게).
  // 이웃의 이웃까지는 겹친 묶음이 그 날을 통째로 건너 이어질 때만 본다 (매일 밤 자정을 넘기는 기록이 있어도 며칠만 보게)
  const end = (w: { from: number; to: number }) => slotEnd({ start: w.from, end: w.to })
  // 앞날에서 넘어온 조각과 겹쳐 이어진 묶음이 day 를 지나 다음 날로 넘어가나
  const bridges = (day: string): boolean => {
    let reach = 0
    for (const w of timedByDate[addDays(day, -1)] ?? []) reach = Math.max(reach, end(w) - DAY_MINUTES)
    for (const w of [...(timedByDate[day] ?? [])].sort((a, b) => a.from - b.from)) {
      if (w.from >= reach) break
      reach = Math.max(reach, end(w))
    }
    return reach > DAY_MINUTES
  }
  for (const d of days) {
    let lo = d
    while (overnight.has(addDays(lo, -1)) && (lo === d || bridges(lo))) lo = addDays(lo, -1)
    const chain = [lo]
    for (let day = lo; day < d || (overnight.has(day) && (day === d || bridges(day)));) chain.push(day = addDays(day, 1))
    const whole = new Map(chain.flatMap((day, i) => (timedByDate[day] ?? []).map(w => [w.id, { ...w, i }] as const)))
    const items = [...whole.values()].map(w => ({ id: w.id, start: w.i * DAY_MINUTES + w.from, end: w.i * DAY_MINUTES + w.to }))
    for (const p of layoutDay(items)) {
      const { i, ...w } = whole.get(p.id)!
      const at = { ...w, col: p.col, cols: p.cols }
      const visualEnd = p.visualEnd - i * DAY_MINUTES
      // 자정을 넘기는 일정은 그날 끝까지, 나머지는 다음 날 0시부터 이어 그린다
      const over = w.to > DAY_MINUTES
      if (chain[i] === d) {
        out[d].timed.push(over
          ? { ...at, start: w.from, end: DAY_MINUTES, visualEnd: DAY_MINUTES, more: true }
          : { ...at, start: w.from, end: w.to, visualEnd })
      } else if (over && chain[i + 1] === d) {
        out[d].timed.push({ ...at, start: 0, end: w.to - DAY_MINUTES, visualEnd: visualEnd - DAY_MINUTES, tail: true })
      }
    }
    out[d].timed.sort((a, b) => a.start - b.start || a.col - b.col)
  }
  // 종일 일정 → 할 일 순. 여러 날 일정은 한 줄(주) 안에서 날마다 같은 높이에 오게 자리를 정해 둔다 (칩을 이어 붙여 그리므로)
  const rowLen = days.length > 7 ? 7 : days.length
  for (let r = 0; r < days.length; r += rowLen) placeAllDay(out, days.slice(r, r + rowLen), unfolded)
  return out
}

// 한 줄에 놓이는 날들의 종일 칸을 정리한다.
// 여러 날 일정마다 그 줄에서 쓸 높이(위에서 몇 번째)를 정하고 — 일찍 시작하고 긴 것부터, 비어 있는 가장 위 —
// 날마다 그 높이에 놓는다. 그 위가 비면 하루짜리 일정으로 메우고, 메울 것이 없으면 빈 자리(GAP)를 둔다.
function placeAllDay(out: Record<string, DayData>, row: string[], unfolded: (t: Todo) => boolean): void {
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
    const fillers = singles.filter(t => !unfolded(t))
    const placed: Todo[] = []
    for (let n = 0; n <= Math.max(-1, ...multi.map(t => lane.get(t.id)!)); n++) {
      placed.push(multi.find(t => lane.get(t.id) === n) ?? fillers.shift()
        ?? { id: `${GAP_ID}${d}-${n}`, text: '', done: false, kind: 'event', date: d })
    }
    out[d].allDay = [...placed, ...singles.filter(t => !placed.includes(t)), ...all.filter(t => t.kind !== 'event')]
  }
}

// 하위 항목 고치기 — at 번째를 text 로 (비우면 뺀다). at 이 null 이면 끝에 더한다 (여러 줄을 붙여 넣으면 한 줄에 하나씩).
// 남는 것이 없으면 undefined
export function editItems(items: string[], at: number | null, text: string): string[] | undefined {
  const lines = text.split(/\r?\n/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const next = at === null ? [...items, ...lines] : [...items.slice(0, at), ...lines, ...items.slice(at + 1)]
  return next.length ? next : undefined
}

// 종일 일정의 마지막 날 (하루짜리면 그날)
export const lastDayOf = (t: Todo): string | undefined => (t.endDate && t.date && t.endDate > t.date ? t.endDate : t.date)

// 이 날들 가운데 하루라도 걸쳐 있나 (days 는 이어진 날짜들) — 여러 날 일정, 자정을 넘긴 블록의 다음 날 조각도 친다
export function showsIn(t: Todo, days: string[]): boolean {
  if (!t.date || !days.length) return false
  const overnight = !!t.start && timeSpan({ start: t.start, end: t.end }).end > DAY_MINUTES
  const last = overnight ? addDays(t.date, 1) : lastDayOf(t)!
  return t.date <= days[days.length - 1] && last >= days[0]
}

// 종일 일정의 끝을 end 날짜로 늘리거나 줄인 것 — 시작일보다 앞으로는 줄지 않는다 (하루짜리가 된다)
export function stretchTo(t: Todo, end: string): Todo {
  const { endDate: _, ...rest } = t
  return t.date && end > t.date ? { ...rest, endDate: end } : rest
}

export const isMultiDay = (t: Todo) => t.kind === 'event' && !t.start && !!t.date && !!t.endDate && t.endDate > t.date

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

// 2일 보기의 첫날 — 고른 날이 보이는 이틀 안이면 그대로 두고, 밖이면 고른 날이 오른쪽(전날 다음)에 오게 옮긴다
export function twoDayStart(first: string, day: string): string {
  const at = daysBetween(first, day)
  return at >= 0 && at < 2 ? first : addDays(day, -1)
}

// 시간표에서 끝을 끌 때의 끝 시각 — 일정이 시작하는 날 0시부터 센 분. at: 포인터의 시각(분).
// 다음 날 칸으로 끌면 자정을 넘긴다. 길이는 24시간 미만이라 시작 시각보다 이른 곳일 때만 넘긴 것으로 친다
// (늘리다가 옆 칸으로 조금 벗어난 것과 가른다). 이미 넘어온 조각(tail)을 그 칸에서 끌면 늘 다음 날이다
export function resizeEnd(start: number, at: number, step: number, nextDay: boolean, tail: boolean): number {
  const m = Math.min(DAY_MINUTES, Math.max(0, at))
  const end = nextDay && (tail || m < start) ? m + DAY_MINUTES : m
  return Math.min(start + DAY_MINUTES - step, Math.max(start + step, end))
}

// 시간표에서 시작을 끌 때의 시작 시각 — 일정이 시작하던 날 0시부터 센 분. 끝(end)은 그대로 둔다.
// side: 포인터가 있는 칸이 시작하던 날보다 앞(음수)인지 뒤(양수)인지. resizeEnd 와 거울처럼 —
// 앞날 칸에서 끝 시각보다 늦은 곳이면 앞날에 시작하고(음수), 자정을 넘긴 일정을 다음 날 칸에서 끝보다 이른 곳으로 끌면 다음 날에 시작한다(1440 이상)
export function resizeStart(end: number, at: number, step: number, side: number): number {
  const m = Math.min(DAY_MINUTES - step, Math.max(0, at))
  const start = side < 0 && m > end ? m - DAY_MINUTES : side > 0 && m < end - DAY_MINUTES ? m + DAY_MINUTES : m
  return Math.max(end - DAY_MINUTES + step, Math.min(end - step, start))
}

// 시작을 끈 것 → 저장할 값. 날짜는 시작하는 날이 바뀔 때만 담는다
export function startPatch(day: string, start: number, end: number): { date?: string; start: string; end: string } {
  const shift = Math.floor(start / DAY_MINUTES)
  const off = shift * DAY_MINUTES
  return { ...(shift && { date: addDays(day, shift) }), start: formatMinutes(start - off), end: endTime(end - off) }
}

export function shiftMonth(anchor: string, n: number): string {
  const d = new Date(anchor + 'T00:00:00')
  return localDateStr(new Date(d.getFullYear(), d.getMonth() + n, 1))
}

// 연 보기의 날짜별 기록량 — 그날 잡힌 일정·할 일 수 (끝냈든 아니든). 여러 날 일정은 걸친 날마다 하나씩.
// 달력에 그리는 것만 센다 — 반복 할 일은 한 날(과 오늘)만, 하위 할 일은 빼고.
export function countByDate(todos: Todo[], color?: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const t of todos) {
    if (!t.date || t.repeat || t.parentId || (color && colorKey(t) !== color)) continue
    const last = t.kind === 'event' && t.endDate && t.endDate > t.date ? t.endDate : t.date
    for (let d = t.date; d <= last; d = addDays(d, 1)) out.set(d, (out.get(d) ?? 0) + 1)
  }
  return out
}

// 기록량 → 망점 크기 단계 (0: 없음, 1~4) — 한 해에서 가장 많은 날을 4로 잡고 나눈다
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

// 정한 때 — 그 시각까지만 센다 (day 0시부터 센 분)
type Until = { day: string; min: number }

// 이 날들(from ~ to)에 시간을 잡은 일정·블록의 길이(분)를 keysOf 가 준 이름마다 더한다. 이름이 없으면 세지 않는다.
// 겹친 시간은 한 번만 센다 — 겹친 것들이 똑같이 나눠 갖는다. 종일 일정, 그리고 countByDate 처럼 반복·하위 할 일은 뺀다.
function sumMinutes(todos: Todo[], from: string, to: string, keysOf: (t: Todo) => string[], until?: Until): Map<string, number> {
  const limit = until ? daysBetween(from, until.day) * DAY_MINUTES + until.min : Infinity
  const edges: { at: number; open: boolean; item: { key: string } }[] = []
  for (const t of todos) {
    if (!t.date || t.date < from || t.date > to || !t.start || !t.end || t.repeat || t.parentId) continue
    const span = timeSpan({ start: t.start, end: t.end })
    const base = daysBetween(from, t.date) * DAY_MINUTES
    const start = base + span.start
    const end = Math.min(base + span.end, limit)
    if (end <= start) continue
    for (const key of keysOf(t)) {
      const item = { key }
      edges.push({ at: start, open: true, item }, { at: end, open: false, item })
    }
  }
  edges.sort((a, b) => a.at - b.at)
  const sums = new Map<string, number>()
  const active = new Set<{ key: string }>()
  let last = 0
  for (const { at, open, item } of edges) {
    const share = active.size ? (at - last) / active.size : 0
    for (const a of active) sums.set(a.key, (sums.get(a.key) ?? 0) + share)
    last = at
    if (open) active.add(item)
    else active.delete(item)
  }
  return sums
}

// 색별 시간 — 색(팔레트의 원래 색)마다, 일정과 할 일로 나눠. 합계가 많은 순, 같으면 팔레트 순.
// 색을 고르지 않은 것은 기본 색으로 센다 (일정은 둘째 색, 할 일은 첫 색).
export function minutesByColor(todos: Todo[], from: string, to: string, palette: readonly string[], until?: Until): { color: string; event: number; task: number }[] {
  const sums = sumMinutes(todos, from, to, t => {
    const color = colorKey(t)
    return color ? [`${t.kind === 'event' ? 'event' : 'task'}:${color}`] : []
  }, until)
  return palette.filter(c => sums.has(`event:${c}`) || sums.has(`task:${c}`))
    .map(c => ({ color: c, event: Math.round(sums.get(`event:${c}`) ?? 0), task: Math.round(sums.get(`task:${c}`) ?? 0) }))
    .sort((a, b) => b.event + b.task - a.event - a.task)
}

// 프로젝트별 시간 — 확정한 코딩 작업 블록(work 가 있는 것)만. 많은 순, 같으면 먼저 나온 순.
// 한 블록에 프로젝트가 여럿이면 (예전에 합쳐서 확정한 것) 그 시간을 똑같이 나눈다
export function minutesByProject(todos: Todo[], from: string, to: string, until?: Until): { project: string; minutes: number }[] {
  const sums = sumMinutes(todos, from, to, t => [...new Set(t.work?.map(w => w.project))], until)
  return [...sums].map(([project, minutes]) => ({ project, minutes: Math.round(minutes) })).sort((a, b) => b.minutes - a.minutes)
}

// 돌아보기의 기간 — 고른 날이 든 하루·주·달·해(from ~ to)와, 견줄 앞 기간(하루는 지난주 같은 요일).
// until: 앞 기간을 셀 끝 — 오늘에 해당하는 날. 그 달에 없는 날이면 마지막 날 (3월 31일 → 2월 28일)
export function reviewRange(span: ReviewSpan, day: string, today: string): { from: string; to: string; before: { from: string; to: string; until: string } } {
  if (span === 'day' || span === 'week') {
    const from = span === 'week' ? weekStartStr(day) : day
    const to = span === 'week' ? addDays(from, 6) : day
    return { from, to, before: { from: addDays(from, -7), to: addDays(to, -7), until: addDays(today, -7) } }
  }
  const months = span === 'month' ? 1 : 12
  const from = span === 'month' ? shiftMonth(day, 0) : `${day.slice(0, 4)}-01-01`
  const beforeFrom = shiftMonth(from, -months)
  const untilMonth = shiftMonth(today, -months)
  const sameDay = addDays(untilMonth, Number(today.slice(8)) - 1)
  const lastDay = addDays(shiftMonth(untilMonth, 1), -1)
  return {
    from, to: addDays(shiftMonth(from, months), -1),
    before: { from: beforeFrom, to: addDays(from, -1), until: sameDay < lastDay ? sameDay : lastDay },
  }
}

// 월 보기에서 한 줄로 묶을 작업 — 시간을 잡아 끝낸 할 일. 확정한 코딩 작업 블록이 이 모양이다
// (예전에 확정한 블록에는 work 가 없어서 모양으로 가린다). 따로 색을 고른 것은 눈에 띄게 둔 것이니 묶지 않는다
export const isWorkBlock = (t: Todo): boolean =>
  t.kind !== 'event' && t.done && !!t.start && (!!t.work || !t.color || colorKey(t) === TASK_COLOR)

// 여러 구간이 차지하는 시간(분) — 겹친 시간은 한 번만 센다
export function coveredMinutes(spans: { from: number; to: number }[]): number {
  let sum = 0, reach = 0
  for (const { from, to } of [...spans].sort((a, b) => a.from - b.from)) {
    sum += Math.max(0, to - Math.max(from, reach))
    reach = Math.max(reach, to)
  }
  return sum
}

const WORKS_ID_PREFIX = '__works__:'  // 주 보기에서 합쳐 그린 작업 블록 (저장된 할 일이 아니다)

// 블록 하나에 든 작업들 — 작업이 하나이거나 목록이 없으면 블록 제목이 그 작업의 이름이다 (확정하면서 고쳤을 수 있다)
export const worksIn = (t: Todo): NonNullable<Todo['work']> =>
  t.work && t.work.length > 1 ? t.work : [{ name: t.text, project: t.work?.[0]?.project ?? t.text, ...(t.work?.[0]?.url && { url: t.work[0].url }) }]

// 주 보기 — 같은 날 겹치거나 맞닿는 작업 블록(isWorkBlock)을 한 블록으로 합쳐 그린다. 저장된 블록은 그대로다.
// 제목은 가장 긴 블록의 것에 나머지 작업 수를 붙인다 (more: '이름 외 N건').
// 하위 할 일이 있는 블록(hasChildren)은 그것이 안 보이게 되므로, 자정을 넘기는 블록은 두 날에 걸치므로 합치지 않는다.
// groups: 합친 블록의 id → 그 안의 블록들 (시작 시각 순)
export function mergeWorks(todos: Todo[], hasChildren: (id: string) => boolean, more: (name: string, rest: number) => string): { todos: Todo[]; groups: Map<string, Todo[]> } {
  const spans = todos
    .filter(t => t.date && !t.repeat && !t.parentId && isWorkBlock(t) && !hasChildren(t.id))
    .map(todo => ({ todo, ...timeSpan({ start: todo.start!, end: todo.end }) }))
    .filter(s => s.end <= DAY_MINUTES)
    .sort((a, b) => a.todo.date!.localeCompare(b.todo.date!) || a.start - b.start)
  const runs: (typeof spans)[] = []
  let reach = 0  // 지금 묶음이 자리를 차지하는 끝 — 아주 짧은 블록은 실제 끝보다 늦다 (나란히 놓일 것은 합친다)
  for (const s of spans) {
    const run = runs[runs.length - 1]
    if (run && run[0].todo.date === s.todo.date && s.start <= reach) {
      run.push(s)
      reach = Math.max(reach, slotEnd(s))
    } else {
      runs.push([s])
      reach = slotEnd(s)
    }
  }

  const groups = new Map<string, Todo[]>()
  const merged: Todo[] = []
  for (const run of runs) {
    if (run.length < 2) continue
    const lead = run.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a)).todo
    // 여러 작업을 이어 적은 제목('A · B', 'A 외 2건')이면 맨 앞의 작업 이름만
    const title = worksIn(lead).find(w => lead.text.startsWith(w.name))?.name ?? lead.text
    const work = [...new Map(run.flatMap(s => worksIn(s.todo)).map(w => [`${w.project}\n${w.name}`, w])).values()]
    const id = WORKS_ID_PREFIX + run[0].todo.id
    groups.set(id, run.map(s => s.todo))
    merged.push({
      id, text: work.length > 1 ? more(title, work.length - 1) : title, done: true, date: lead.date, work,
      start: formatMinutes(run[0].start), end: endTime(Math.max(...run.map(s => s.end))),
    })
  }
  const inside = new Set([...groups.values()].flat())
  return { todos: [...todos.filter(t => !inside.has(t)), ...merged], groups }
}

// 날마다 찍을 색 점 — 그날의 일정·시간 블록의 색을 겹치지 않게 max 개까지 (종일 → 시간 순). 시간 없는 할 일은 빼고
export function dayColors(todos: Todo[], days: string[], max = 3): Map<string, string[]> {
  const data = buildDays(todos, days)
  return new Map(days.map(d => {
    const items = [...data[d].allDay.filter(t => t.kind === 'event' && !t.id.startsWith(GAP_ID)), ...data[d].timed.filter(ev => !ev.tail).map(ev => ev.todo)]
    return [d, [...new Set(items.map(t => colorKey(t)!))].slice(0, max)]
  }))
}

// 하루의 목록 — 종일(일정 → 할 일) 다음 시간 순. 자정을 넘겨 온 것은 시작한 날에만 적는다. time 은 'H:MM' 또는 종일이면 null.
// eventsAndBlocks: 시간 없는 할 일은 빼고 일정·시간 블록만 (사이드바 일정 목록)
export function dayItems(todos: Todo[], day: string, eventsAndBlocks = false): { todo: Todo; time: string | null }[] {
  const { allDay, timed } = buildDays(todos, [day])[day]
  return [
    ...allDay.filter(t => !eventsAndBlocks || t.kind === 'event').map(t => ({ todo: t, time: null })),
    ...timed.filter(ev => !ev.tail).map(ev => ({ todo: ev.todo, time: shortTime(ev.start) })),
  ]
}

// 사이드바의 D-day — 표시해 둔 일정이 며칠 남았나 (가까운 것부터). 반복 일정은 다음 회차로 세고, 여러 날 일정은 끝날 때까지 0, 지난 것은 뺀다
export function ddays(all: Todo[], today: string): { todo: Todo; left: number }[] {
  return all
    .filter(t => t.kind === 'event' && t.dday && t.date)
    .flatMap(t => {
      const length = t.endDate ? Math.max(0, daysBetween(t.date!, t.endDate)) : 0
      const todo = nearestOccurrence(t, addDays(today, -length))
      return todo && lastDayOf(todo)! >= today ? [{ todo, left: Math.max(0, daysBetween(today, todo.date!)) }] : []
    })
    .sort((a, b) => a.left - b.left || (a.todo.start ?? '').localeCompare(b.todo.start ?? ''))
}
