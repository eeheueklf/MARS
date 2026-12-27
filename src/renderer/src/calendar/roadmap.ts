import { AREAS, type Area, type Goal, type Mark, type Plan, type PlanKind, type Roadmap } from '../types/goal'
import type { Todo } from '../types/todo'
import { isRepeatDay, repeatOf } from '../hooks/todoOps'
import { occurrenceId } from '../../../shared/repeat'
import { addDays, daysBetween, localDateStr, weekStartStr } from '../utils/date'

// 로드맵의 규칙 — 화면과 나눠 두어 test/ 에서 바로 시험한다. 한 해는 1월 1일부터 12월 31일까지 52주다.
// start 는 그해 첫 주가 시작하는 날(1월 1 ~ 7일). 그 앞의 며칠은 1주차에, 남는 끝 며칠은 52주차에 넣는다

export const WEEKS = 52
export const CHECK_WEEK = 6      // 시작하고 이만큼 되면 숫자를 한 번 고친다
const QUARTER = 13
export const MAX_LIGHT = 2       // 가볍게 하는 주는 잇달아 이만큼까지

export const isRest = (week: number): boolean => week % QUARTER === 0  // 분기 끝 — 밀린 것을 따라잡는 주
export function weekOf(start: string, day: string): number {
  const week = Math.floor(daysBetween(start, day) / 7) + 1
  const years = Number(day.slice(0, 4)) - Number(start.slice(0, 4))
  return years < 0 ? Math.min(0, week) : years > 0 ? Math.max(WEEKS + 1, week) : clamp(week, 1, WEEKS)
}
export const firstDay = (start: string, week: number): string => week === 1 ? `${start.slice(0, 4)}-01-01` : addDays(start, (week - 1) * 7)
export const lastDay = (start: string, week: number): string => week === WEEKS ? `${start.slice(0, 4)}-12-31` : addDays(start, week * 7 - 1)
export const linkOf = (g: Goal): string => g.link ?? g.id
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
const round1 = (n: number) => Number(n.toFixed(1))

// ── 달 ── 1월이 1

const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1
export const plusMonths = (ym: string, n: number): string => {
  const i = monthIndex(ym) + n
  return `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`
}
// 로드맵의 열두 달 'YYYY-MM'
export const monthsOf = (start: string): string[] => Array.from({ length: 12 }, (_, i) => plusMonths(start, i))
// 주가 드는 달 — 한 주의 가운데 날로 정한다
const monthOf = (start: string, week: number) =>
  clamp(monthIndex(addDays(start, week * 7 - 4)) - monthIndex(start) + 1, 1, 12)
function lastWeekOf(start: string, month: number): number {
  if (month === 12) return WEEKS
  let last = 1
  for (let w = 1; w <= WEEKS; w++) if (monthOf(start, w) === month) last = w
  return last
}
// 그날이 든 주의 달 'YYYY-MM'
export const weekMonth = (start: string, day: string): string => plusMonths(start, monthOf(start, clamp(weekOf(start, day), 1, WEEKS)) - 1)
// 그 달에 드는 첫 주의 첫날 — 그 달부터 하는 목표가 시작하는 날
export function monthStart(start: string, ym: string): string {
  let week = 1
  while (week < WEEKS && plusMonths(start, monthOf(start, week) - 1) < ym) week++
  return firstDay(start, week)
}
export function nthWeekday(ym: string, nth: number, dow: number): string {
  const first = new Date(`${ym}-01T00:00:00`)
  return localDateStr(new Date(first.getFullYear(), first.getMonth(), 1 + (dow - first.getDay() + 7) % 7 + (nth - 1) * 7))
}

// ── 계단 ──

export type Stair = {
  first: number                                       // 목표가 차지하는 주들
  last: number
  weeks: ({ value: number; height: number } | null)[] // 주마다 그때까지의 숫자와 칸의 높이(0 ~ 1). 0 번은 비운다
  steps: { week: number; value: number; month?: string; date?: string; hold?: boolean }[]  // month: 그 달 말까지, date: 정한 날
  check?: { week: number; value: number }             // 6주차에 볼 기준
  total: number
}

export function stairOf(goal: Pick<Goal, 'plan' | 'from' | 'ended'>, start: string): Stair {
  const { plan } = goal
  const first = goal.from ? clamp(weekOf(start, goal.from), 1, WEEKS) : 1
  const from = monthOf(start, first)
  const to = clamp(monthIndex(plan.until) - monthIndex(start) + 1, from, 12)
  const end = lastWeekOf(start, to)
  const last = goal.ended ? clamp(weekOf(start, goal.ended), first, end) : end
  const weeks: Stair['weeks'] = Array(WEEKS + 1).fill(null)
  const steps: Stair['steps'] = []
  const month = (m: number) => plusMonths(start, m - 1)
  const checkWeek = first + CHECK_WEEK - 1
  const checked = (value: number) => checkWeek < end ? { check: { week: checkWeek, value } } : {}

  if (plan.kind === 'change') {
    const span = Math.max(1, to - from + 1 - plan.hold)
    const at = (m: number) => m === to ? plan.to : plan.steps?.[month(m)] ?? plan.from + (plan.to - plan.from) * clamp((m - from + 1 - plan.hold) / span, 0, 1)
    const low = Math.min(plan.from, plan.to)
    const range = Math.abs(plan.to - plan.from) || 1
    for (let m = from; m <= to; m++) steps.push({ week: lastWeekOf(start, m), value: round1(at(m)), month: month(m), ...(m - from < plan.hold && m < to ? { hold: true } : {}) })
    for (let w = first; w <= last; w++) {
      const v = at(clamp(monthOf(start, w), from, to))
      weeks[w] = { value: round1(v), height: clamp(0.28 + 0.72 * (v - low) / range, 0.1, 1) }
    }
    const value = plan.check ?? round1(plan.from + (at(Math.min(from + 2, to)) - plan.from) / 3)
    return { first, last, weeks, steps, total: plan.to, ...checked(value) }
  }

  if (plan.kind === 'sum' && plan.monthly) {
    const upTo = (m: number) => (m - from + 1) * plan.per  // 그 달 말까지
    const total = upTo(to)
    for (let w = first; w <= last; w++) {
      const value = upTo(clamp(monthOf(start, w), from, to))
      weeks[w] = { value, height: 0.22 + 0.78 * value / (total || 1) }
    }
    for (let m = from; m <= to; m++) steps.push({ week: lastWeekOf(start, m), value: upTo(m), month: month(m) })
    return { first, last, weeks, steps, total, ...checked(plan.per) }
  }

  if (plan.kind === 'sum') {
    const upTo = (week: number) => {
      let n = 0
      for (let w = first; w <= week; w++) if (!isRest(w)) n++
      return n * plan.per
    }
    const total = upTo(end)
    for (let w = first; w <= last; w++) weeks[w] = { value: upTo(w), height: 0.22 + 0.78 * upTo(Math.min(end, lastWeekOf(start, monthOf(start, w)))) / (total || 1) }
    if (checkWeek < end) steps.push({ week: checkWeek, value: upTo(checkWeek) })
    for (let w = QUARTER; w < end; w += QUARTER) if (w > checkWeek) steps.push({ week: w, value: upTo(w), month: month(w / QUARTER * 3) })
    steps.push({ week: end, value: total, month: month(to) })
    return { first, last, weeks, steps, total, ...checked(Math.round(upTo(first + QUARTER - 1) / 3)) }
  }

  const begin = goal.from ?? firstDay(start, 1)
  for (let m = from; m <= to; m++) {
    const date = nthWeekday(month(m), plan.nth, plan.dow)
    const week = weekOf(start, date)
    if (date < begin || week > WEEKS || (goal.ended && date > goal.ended)) continue
    weeks[week] = { value: steps.length + 1, height: 1 }
    steps.push({ week, value: steps.length + 1, date })
  }
  return { first, last, weeks, steps, total: steps.length }
}

// 종류를 고르면 처음 채워 두는 값
// 단위는 고르지 않는다 — 횟수는 늘 '번'이고, 바꾸는 숫자의 단위는 목표 이름에 있다. 전에 적은 단위는 그대로 보인다
export function newPlan(kind: PlanKind, until: string, unit: string): Plan {
  if (kind === 'change') return { kind, from: 0, to: 10, unit: '', until, hold: 0 }
  if (kind === 'sum') return { kind, per: 3, unit, until }
  return { kind, nth: 1, dow: 6, until }
}

// 빈 로드맵에 채워 보는 예시 — 재는 방법이 하나씩 보이게. 해 중간이면 이번 주부터
export function exampleGoals(names: Record<Area, string>, saving: number, unit: string, start: string, week: number): Goal[] {
  const until = monthsOf(start)[11]
  const plans: Record<Area, Plan> = {
    money: { kind: 'change', from: 0, to: saving, unit: '', until, hold: 0 },
    me: { kind: 'sum', per: 3, unit, until },
    people: { kind: 'date', nth: 3, dow: 6, until },
  }
  return AREAS.map(area => ({ id: crypto.randomUUID(), area, name: names[area], plan: plans[area], from: week > 1 ? firstDay(start, week) : undefined }))
}

// ── 목표 고르기 ──

// 그 주에 하고 있는 목표 — 갈래마다 하나. 사이에 비면 앞서 한 것, 아직 시작 전이면 첫 목표
export function goalAt(map: Roadmap, area: Area, week: number): Goal | undefined {
  const own = map.goals.filter(g => g.area === area).sort((a, b) => stairOf(a, map.start).first - stairOf(b, map.start).first)
  return own.findLast(g => stairOf(g, map.start).first <= week) ?? own[0]
}
export const goalsAt = (map: Roadmap, week: number): Goal[] => AREAS.flatMap(a => goalAt(map, a, week) ?? [])

// 이 목표가 끝난 다음 주 — 다음 목표를 시작할 수 있는 첫날. 남은 주가 없으면 없다
export function nextStart(goals: Goal[], start: string): string | undefined {
  const last = Math.max(0, ...goals.map(g => stairOf(g, start).last))
  return last < WEEKS ? firstDay(start, last + 1) : undefined
}

// ── 할 일 잇기 ──

export type LinkedItem = { id: string; todoId: string; text: string; date: string; done: boolean; goal: Goal; event: boolean }

// from ~ to 에 이 목표들에 이어진 할 일과 일정, 날짜 차례로. 반복 할 일은 차례인 날과 한 날마다 하나 (반복 일정은 펼쳐서 줄 것)
export function linkedItems(todos: Todo[], goals: Goal[], from: string, to: string): LinkedItem[] {
  const byLink = new Map(goals.map(g => [linkOf(g), g]))
  const out: LinkedItem[] = []
  for (const t of todos) {
    const goal = t.goal && byLink.get(t.goal)
    if (!goal) continue
    const rule = repeatOf(t)
    if (!rule) {
      if (t.date && t.date >= from && t.date <= to) out.push({ id: t.id, todoId: t.id, text: t.text, date: t.date, done: t.done, goal, event: t.kind === 'event' })
      continue
    }
    for (let day = from; day <= to; day = addDays(day, 1)) {
      const done = !!t.completedDates?.includes(day)
      if (done || isRepeatDay(rule, day)) out.push({ id: occurrenceId(t.id, day), todoId: t.id, text: t.text, date: day, done, goal, event: false })
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

// ── 이룬 만큼 ──

const inWeek = (start: string, week: number, date: string) => weekOf(start, date) === week

// 이어진 할 일을 한 날들과 그때 오르는 숫자
const doneDays = (g: Goal, todos: Todo[]): Mark[] => todos.flatMap(t =>
  t.goal !== linkOf(g) || t.kind === 'event' ? []
    : (t.repeat ? t.completedDates ?? [] : t.done && t.date ? [t.date] : []).map(date => ({ date, value: t.amount ?? 1 })))

// 쌓기 목표의 주마다 한 수 — 직접 적은 주는 적은 숫자로
export function sumByWeek(g: Goal, todos: Todo[], start: string): Map<number, number> {
  const { first, last } = stairOf(g, start)
  const map = new Map<number, number>()
  const within = (date: string) => { const w = weekOf(start, date); return w >= first && w <= last ? w : 0 }
  for (const { date, value } of doneDays(g, todos)) {
    const w = within(date)
    if (w) map.set(w, (map.get(w) ?? 0) + value)
  }
  for (const { date, value } of g.log ?? []) {
    const w = within(date)
    if (w) map.set(w, value)
  }
  return map
}

// 달마다 하는 목표가 그 주까지 그 달에 한 수
export const sumInMonth = (g: Goal, todos: Todo[], start: string, week: number): number =>
  round1([...sumByWeek(g, todos, start)].reduce((n, [w, value]) => w <= week && monthOf(start, w) === monthOf(start, week) ? n + value : n, 0))

// 지금 숫자
export function valueOf(g: Goal, todos: Todo[], start: string): number {
  if (g.plan.kind === 'change') return g.log?.at(-1)?.value ?? g.plan.from
  if (g.plan.kind === 'sum') return round1([...sumByWeek(g, todos, start).values()].reduce((a, b) => a + b, 0))
  return doneDates(g, start).length
}

// 정한 날 가운데 해낸 날들
export const doneDates = (g: Goal, start: string): string[] =>
  stairOf(g, start).steps.flatMap(s => s.date && g.log?.some(m => m.date === s.date && m.value) ? [s.date] : [])

// 목표까지 온 만큼 (0 ~ 1)
export function shareOf(g: Goal, todos: Todo[], start: string): number {
  const value = valueOf(g, todos, start)
  if (g.plan.kind !== 'change') return clamp(value / (stairOf(g, start).total || 1), 0, 1)
  const { from, to } = g.plan
  if (from === to) return value === to ? 1 : 0
  return clamp((value - from) / (to - from), 0, 1)
}

// 그 주에 한 만큼 (0 ~ 1) — 셀 것이 없는 주면 null
export function weekRate(g: Goal, todos: Todo[], start: string, week: number): number | null {
  const stair = stairOf(g, start)
  if (week < stair.first || week > stair.last) return null
  if (g.plan.kind === 'sum' && g.plan.monthly) return isRest(week) ? null : clamp(sumInMonth(g, todos, start, week) / (g.plan.per || 1), 0, 1)
  if (g.plan.kind === 'sum') return isRest(week) ? null : clamp((sumByWeek(g, todos, start).get(week) ?? 0) / (g.plan.per || 1), 0, 1)
  if (g.plan.kind === 'date') {
    const step = stair.steps.find(s => s.week === week)
    return step ? Number(doneDates(g, start).includes(step.date!)) : null
  }
  const items = linkedItems(todos, [g], firstDay(start, week), lastDay(start, week)).filter(i => !i.event)
  return items.length ? items.filter(i => i.done).length / items.length : null
}

// 두 주 잇달아 절반을 못 채웠나 — week 까지에서 셀 수 있는 마지막 두 주로 본다. 따라잡는 주와 가볍게 한 주는 건너뛴다
export function isHard(map: Roadmap, todos: Todo[], week: number): boolean {
  const rates: number[] = []
  for (let w = Math.min(week, WEEKS); w >= 1 && rates.length < 2; w--) {
    if (isRest(w) || isLight(map, w)) continue
    // 달마다 하는 목표는 그 달의 마지막 주에만 본다 — 아직 남은 달을 못 한 것으로 세지 않게
    const own = goalsAt(map, w).filter(g => g.plan.kind !== 'sum' || !g.plan.monthly || lastWeekOf(map.start, monthOf(map.start, w)) === w).flatMap(g => weekRate(g, todos, map.start, w) ?? [])
    if (own.length) rates.push(own.reduce((a, b) => a + b, 0) / own.length)
  }
  return rates.length === 2 && rates.every(r => r < 0.5)
}

// ── 고치기 ──

export function setMark(g: Goal, date: string, value: number | null): Goal {
  const rest = (g.log ?? []).filter(m => m.date !== date)
  const log = value === null ? rest : [...rest, { date, value }].sort((a, b) => a.date.localeCompare(b.date))
  return { ...g, log: log.length ? log : undefined }
}

// 그 주에 적은 숫자를 바꾼다 — 한 주에 하나만 남긴다. 비우면 다시 할 일로 센다
export function setWeekMark(g: Goal, start: string, week: number, date: string, value: number | null): Goal {
  const log = (g.log ?? []).filter(m => !inWeek(start, week, m.date))
  return setMark({ ...g, log }, date, value)
}
export const weekMark = (g: Goal, start: string, week: number): number | undefined =>
  g.log?.findLast(m => inWeek(start, week, m.date))?.value

export const isLight = (map: Roadmap, week: number): boolean => !!map.light?.some(d => inWeek(map.start, week, d))

// 이 주부터 가볍게 할 수 있는 주 수 — 앞에서 이미 가볍게 했으면 그만큼 뺀다
export function lightRoom(map: Roadmap, week: number): number {
  let used = 0
  while (used < MAX_LIGHT && isLight(map, week - 1 - used)) used++
  return Math.min(MAX_LIGHT - used, WEEKS - week + 1)
}
export function setLight(map: Roadmap, week: number, count: number): Roadmap {
  const rest = (map.light ?? []).filter(d => weekOf(map.start, d) < week)
  const light = [...rest, ...Array.from({ length: count }, (_, i) => firstDay(map.start, week + i))]
  return { ...map, light: light.length ? light : undefined }
}

// 적은 글자를 숫자로 — 쉼표는 빼고 읽는다. 비었으면 null, 숫자가 아니면 undefined
export function readNumber(text: string): number | null | undefined {
  const s = text.replace(/[,\s]/g, '')
  if (!s) return null
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : undefined
}

// ── 해 ──

// 그해 첫 주가 시작하는 날 — 1월 1 ~ 7일 가운데 하나
export const firstStart = (year: number): string => weekStartStr(`${year}-01-07`)

// 처음 보일 해 — 올해나 그 뒤에 목표가 있으면 그해, 없으면 올해 (12월이면 새해)
export function openYear(maps: Roadmap[], today: string): number {
  const year = Number(today.slice(0, 4))
  const own = maps.filter(m => m.goals.length && Number(m.id) >= year).map(m => Number(m.id))
  return own.length ? Math.min(...own) : year + (today.slice(5, 7) === '12' ? 1 : 0)
}

// 다음 해로 이어 갈 목표 — 이룬 숫자에서 다시 시작하고, 끝나는 달은 한 해 뒤로. 할 일은 link 로 계속 이어진다
export function carried(g: Goal, todos: Todo[], start: string, id: string): Goal {
  const { from: _f, ended: _e, log: _l, ...rest } = g
  const until = plusMonths(g.plan.until, 12)
  const plan: Plan = g.plan.kind === 'change'
    ? { kind: 'change', from: valueOf(g, todos, start), to: g.plan.to, unit: g.plan.unit, until, hold: 0 }
    : { ...g.plan, until }
  return { ...rest, id, link: linkOf(g), plan }
}

// 마지막 주부터 다음 해를 시작할 수 있다
export const canStartNext = (map: Roadmap, today: string): boolean => weekOf(map.start, today) >= WEEKS
