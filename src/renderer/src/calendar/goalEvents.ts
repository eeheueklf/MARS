import type { Goal } from '../types/goal'
import type { Todo } from '../types/todo'
import { nearestOccurrence, occurrenceId, removeOccurrence } from '../../../shared/repeat'
import { addDays, daysBetween, parseTime } from '../utils/date'
import { DEFAULT_DURATION, moveStart, timeSpan } from './model'
import { WEEKS, firstDay, lastDay, linkOf, stairOf } from './roadmap'

// 목표와 주간 점검을 달력에 일정으로 넣는 규칙 — 화면과 나눠 두어 test/ 에서 바로 시험한다.
// 고른 요일과 시각은 따로 적지 않고 달력의 일정에서 읽는다. 지난 회차는 바꾸지 않는다

export const REVIEW = 'review'   // 주간 점검 일정의 goal 값

// 달력에 넣은 때 — days 는 매주 하는 요일들(날을 정한 목표는 비운다), start 가 없으면 종일
export type Slot = { days: number[]; start?: string }

// 넣을 일정의 이름과 기간. dates 는 매달 날을 정한 목표의 날들
export type Span = { link: string; text: string; from: string; until: string; dates?: string[] }

export function goalSpan(g: Goal, start: string): Span {
  const stair = stairOf(g, start)
  const until = g.ended ?? lastDay(start, stair.last)
  const span = { link: linkOf(g), text: g.name, from: g.from ?? firstDay(start, 1), until }
  if (g.plan.kind !== 'date') return span
  const dates = stair.steps.map(s => s.date!)
  return { ...span, until: later(until, dates.at(-1) ?? ''), dates }  // 달의 마지막 주는 다음 달에 들 수 있어, 정한 날이 그 뒤에 온다
}
export const reviewSpan = (start: string, text: string): Span => ({ link: REVIEW, text, from: firstDay(start, 1), until: lastDay(start, WEEKS) })

const dowOf = (day: string): number => new Date(day + 'T00:00:00').getDay()
const later = (a: string, b: string): string => a > b ? a : b
const earlier = (a: string, b: string): string => a < b ? a : b
const month = (day: string): string => day.slice(0, 7)

const linked = (all: Todo[], span: Span) => all.filter(t => t.kind === 'event' && t.goal === span.link && t.date && t.date <= span.until)
// 앞으로 회차가 남은 반복 일정들 — 달력에서 '이 날부터'로 고치면 여럿으로 나뉜다. 이른 것부터
const seriesOf = (all: Todo[], span: Span, today: string): Todo[] =>
  linked(all, span).filter(t => t.every && (t.until ?? span.until) >= later(span.from, today)).sort((a, b) => a.date! < b.date! ? -1 : 1)
const slotOfSeries = (t: Todo): Slot => ({ days: t.days ?? [dowOf(t.date!)], start: t.start })
const stop = (all: Todo[], t: Todo, today: string): Todo[] => removeOccurrence(all, occurrenceId(t.id, today), 'after')
// 앞으로 남은, 날마다 하나씩 넣은 일정
const singlesOf = (all: Todo[], span: Span, today: string): Todo[] =>
  linked(all, span).filter(t => !t.every && t.date! >= later(span.from, today))

// 지금 달력에 들어 있는 때 — 없으면 null
export function slotOf(all: Todo[], span: Span, today: string): Slot | null {
  if (span.dates) {
    const [first] = singlesOf(all, span, today)
    return first ? { days: [], start: first.start } : null
  }
  const [series] = seriesOf(all, span, today)
  return series ? slotOfSeries(series) : null
}

const sameDays = (a: number[], b: number[]) => a.length === b.length && a.every(d => b.includes(d))
export const sameSlot = (a: Slot | null, b: Slot | null): boolean =>
  a === b || (!!a && !!b && a.start === b.start && sameDays(a.days, b.days))

// 시작 시각을 바꾼다 — 달력에서 늘려 둔 길이는 지킨다
function timesOf(t: Todo | undefined, start: string | undefined): Pick<Todo, 'start' | 'end'> {
  if (!start) return { start: undefined, end: undefined }
  if (t?.start === start) return { start, end: t.end }
  return moveStart(t?.start ? timeSpan({ start: t.start, end: t.end }) : { start: 0, end: DEFAULT_DURATION }, parseTime(start))
}

const clean = (t: Todo): Todo => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)) as unknown as Todo

// 일정을 넣거나, 바뀐 것만 고치거나, 뺀다(slot 이 null). before 는 고치기 전의 것 — 처음 넣으면 없다.
// 이름과 끝나는 날은 목표에서 바뀌었을 때만 고친다 — 달력에서 따로 고친 것을 덮지 않게
export function placeEvents(all: Todo[], before: Span | null, after: Span, slot: Slot | null, today: string, makeId: () => string): Todo[] {
  const old = before && !before.dates ? seriesOf(all, before, today) : []
  const singles = before?.dates ? singlesOf(all, before, today) : []
  const prior = before && slotOf(all, before, today)
  const stopped = () => old.reduce((left, t) => stop(left, t, today), all)
  const cleared = () => singles.length ? all.filter(t => !singles.includes(t)) : stopped()
  const rename = (t: Todo) => t.text === before?.text ? after.text : t.text
  const base = { done: false, kind: 'event' as const, goal: after.link, text: after.text }
  if (!slot) return cleared()

  if (after.dates) {
    const dates = after.dates.filter(d => d >= today)
    const kept = new Map(singles.map(t => {
      if (!before!.dates!.includes(t.date!)) return [t.id, t.date]  // 달력에서 옮긴 것은 그 날에 둔다
      return [t.id, dates.find(d => month(d) === month(t.date!))]
    }))
    const known = new Set(singles.map(t => month(t.date!)))
    if (singles.length) for (const d of before!.dates!) if (d >= today) known.add(month(d))  // 달력에서 지운 달은 다시 넣지 않는다
    const added = dates.filter(d => !known.has(month(d))).map(date => clean({ ...base, id: makeId(), date, ...timesOf(undefined, slot.start) }))
    const patched = (singles.length ? all : stopped()).flatMap(t => {
      if (!kept.has(t.id)) return [t]
      const date = kept.get(t.id)
      if (!date) return []
      const times = slot.start === prior?.start ? {} : timesOf(t, slot.start)
      return [clean({ ...t, text: rename(t), date, endDate: t.endDate && addDays(t.endDate, daysBetween(t.date!, date)), ...times })]
    })
    return [...patched, ...added]
  }

  const same = sameSlot(slot, prior)
  // 요일이나 시각을 바꾸면 달력에서 나눠 둔 반복을 하나로 합친다. 아니면 나눠 둔 것마다 제 요일과 시각을 지킨다
  const parts = same && old.length ? old : [old[0] as Todo | undefined]
  const start = singles.length ? cleared() : same ? all : old.slice(1).reduce((left, t) => stop(left, t, today), all)
  return parts.reduce((left, t, i) => {
    const last = i === parts.length - 1
    const until = !old.length || (last && before!.until !== after.until) ? after.until
      : last ? old.at(-1)!.until : earlier(t!.until!, after.until)
    const own = t && slotOfSeries(t)
    const when = same && own ? own : slot
    const begin = later(later(after.from, today), same && t && (i || before!.from === after.from) ? t.date! : '')
    const weekly = !t || !sameDays(when.days, own!.days) || t.every === 'week'
    const date = weekly
      ? Array.from({ length: 7 }, (_, n) => addDays(begin, n)).find(d => when.days.includes(dowOf(d)))
      : nearestOccurrence({ ...t, until: undefined, skip: undefined }, begin)!.date
    const without = () => t ? stop(left, t, today) : left
    if (!date || (until && date > until)) return without()
    const days = weekly ? when.days.length > 1 ? [...when.days].sort((a, b) => a - b) : undefined : t.days
    const next: Partial<Todo> = { text: t ? rename(t) : after.text, every: weekly ? 'week' : t.every, days, until, ...timesOf(t, when.start) }
    if (t && nearestOccurrence({ ...t, until: undefined, skip: undefined }, today)?.date === date
      && Object.entries(next).every(([k, v]) => JSON.stringify(t[k as keyof Todo]) === JSON.stringify(v))) return left
    const skip = (same ? t?.skip : old.flatMap(o => o.skip ?? []))?.filter(d => d >= date)
    const made = clean({
      ...base, ...t, ...next, id: t && t.date! < today ? makeId() : t?.id ?? makeId(), date,
      endDate: t?.endDate && addDays(date, daysBetween(t.date!, t.endDate)), skip: skip?.length ? skip : undefined,
    })
    return [...without(), made]
  }, start)
}
