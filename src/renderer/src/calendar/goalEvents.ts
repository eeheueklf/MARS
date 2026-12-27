import type { Goal } from '../types/goal'
import type { Todo } from '../types/todo'
import { nearestOccurrence, occurrenceId, removeOccurrence } from '../../../shared/repeat'
import { addDays, daysBetween, parseTime } from '../utils/date'
import { DEFAULT_DURATION, moveStart, timeSpan } from './model'
import { firstDay, lastDay, linkOf, stairOf } from './roadmap'

// 목표와 주간 점검을 달력에 일정으로 넣는 규칙 — 화면과 나눠 두어 test/ 에서 바로 시험한다.
// 고른 요일과 시각은 따로 적지 않고 달력의 일정에서 읽는다. 지난 회차는 바꾸지 않는다

export const REVIEW = 'review'   // 주간 점검 일정의 goal 값

// 달력에 넣은 때 — days 는 매주 하는 요일들(날을 정한 목표는 비운다), start 가 없으면 종일
export type Slot = { days: number[]; start?: string }

// 넣을 일정의 이름과 기간. dates 는 매달 날을 정한 목표의 날들
export type Span = { link: string; text: string; from: string; until: string; dates?: string[] }

export function goalSpan(g: Goal, start: string): Span {
  const stair = stairOf(g, start)
  return {
    link: linkOf(g), text: g.name, from: g.from ?? firstDay(start, 1), until: g.ended ?? lastDay(start, stair.last),
    ...(g.plan.kind === 'date' ? { dates: stair.steps.map(s => s.date!) } : {}),
  }
}
export const reviewSpan = (year: number, text: string): Span => ({ link: REVIEW, text, from: `${year}-01-01`, until: `${year}-12-31` })

const dowOf = (day: string): number => new Date(day + 'T00:00:00').getDay()
const later = (a: string, b: string): string => a > b ? a : b
const month = (day: string): string => day.slice(0, 7)

const linked = (all: Todo[], span: Span) => all.filter(t => t.kind === 'event' && t.goal === span.link && t.date && t.date <= span.until)
// 앞으로 회차가 남은 반복 일정
const seriesOf = (all: Todo[], span: Span, today: string): Todo | undefined =>
  linked(all, span).findLast(t => t.every && (t.until ?? span.until) >= later(span.from, today))
// 앞으로 남은, 날마다 하나씩 넣은 일정
const singlesOf = (all: Todo[], span: Span, today: string): Todo[] =>
  linked(all, span).filter(t => !t.every && t.date! >= later(span.from, today))

// 지금 달력에 들어 있는 때 — 없으면 null
export function slotOf(all: Todo[], span: Span, today: string): Slot | null {
  if (span.dates) {
    const [first] = singlesOf(all, span, today)
    return first ? { days: [], start: first.start } : null
  }
  const series = seriesOf(all, span, today)
  return series ? { days: series.days ?? [dowOf(series.date!)], start: series.start } : null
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
  const old = before && !before.dates ? seriesOf(all, before, today) : undefined
  const singles = before?.dates ? singlesOf(all, before, today) : []
  const prior = before && slotOf(all, before, today)
  const stopped = () => old ? removeOccurrence(all, occurrenceId(old.id, today), 'after') : all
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

  const begin = later(after.from, today)
  const weekly = !old || !prior || !sameDays(slot.days, prior.days) || old.every === 'week'
  const date = weekly
    ? Array.from({ length: 7 }, (_, i) => addDays(begin, i)).find(d => slot.days.includes(dowOf(d)))
    : nearestOccurrence({ ...old, until: undefined, skip: undefined }, begin)!.date
  if (!date || date > after.until) return cleared()
  const days = weekly ? slot.days.length > 1 ? [...slot.days].sort((a, b) => a - b) : undefined : old.days
  const next: Partial<Todo> = {
    text: old ? rename(old) : after.text, every: weekly ? 'week' : old.every, days,
    until: old && before!.until === after.until ? old.until : after.until, ...timesOf(old, slot.start),
  }
  const same = old && nearestOccurrence({ ...old, until: undefined, skip: undefined }, today)?.date === date
    && Object.entries(next).every(([k, v]) => JSON.stringify(old[k as keyof Todo]) === JSON.stringify(v))
  if (same) return all
  const skip = old?.skip?.filter(d => d >= date)
  const made = clean({
    ...base, ...old, ...next, id: old && old.date! < today ? makeId() : old?.id ?? makeId(), date,
    endDate: old?.endDate && addDays(date, daysBetween(old.date!, old.endDate)), skip: skip?.length ? skip : undefined,
  })
  return [...cleared(), made]
}
