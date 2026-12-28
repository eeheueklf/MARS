// 반복 일정 — 매일·평일마다·매주·2주마다·매월·매년. 기록에는 일정 하나만 두고, 보일 날들에 맞춰 회차를 펼친다.
// 화면(달력)과 메인 프로세스(시작 전 알림)가 같이 쓴다. 날짜는 모두 'YYYY-MM-DD'.

export const EVERY = ['day', 'weekday', 'week', 'biweek', 'month', 'year'] as const
export type Every = (typeof EVERY)[number]

export type Repeating = {
  id: string
  date?: string
  endDate?: string
  every?: Every
  anchorDay?: number  // 월말·윤일 보정 회차에서 시리즈를 나눌 때 원래 일자를 유지한다
  days?: number[]  // 매주 반복에서 고른 요일들 (0 일요일 ~ 6 토요일, 둘 이상일 때만). date 의 요일은 늘 들어 있다
  until?: string   // 이 날까지 되풀이한다 (없으면 끝없이)
  skip?: string[]  // 건너뛰는 회차의 날짜 — 그 회차만 지웠거나 따로 고쳤다
}

const DAY_MS = 86_400_000
const parts = (d: string) => d.split('-').map(Number) as [number, number, number]
const utc = (d: string) => { const [y, m, day] = parts(d); return Date.UTC(y, m - 1, day) }
const str = (ms: number) => new Date(ms).toISOString().slice(0, 10)
export const plusDays = (d: string, n: number): string => str(utc(d) + n * DAY_MS)
const dayGap = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / DAY_MS)

// 날수가 늘 같은 주기
const STEP: Partial<Record<Every, number>> = { day: 1, week: 7, biweek: 14 }

// n 번째 평일 (월~금). 주말에 시작했으면 그 날이 첫 회차이고, 그 뒤로는 평일만 센다
function nthWeekday(first: string, n: number): string {
  if (n === 0) return first
  const dow = dowOf(first)
  const past = dow === 6 ? 1 : dow === 0 ? 2 : 0  // 바로 앞 금요일에서부터 센다
  const from = past ? 5 : dow
  const rest = n % 5
  return plusDays(first, Math.floor(n / 5) * 7 + rest + (from + rest > 5 ? 2 : 0) - past)
}

const dowOf = (d: string): number => new Date(utc(d)).getUTCDay()
// 여러 요일이면 첫 회차에서 한 주 안의 회차까지 며칠씩인가 (첫 회차 자신의 0 부터)
const offsets = (first: string, days: number[]): number[] =>
  [...new Set([0, ...days.map(d => (d - dowOf(first) + 7) % 7)])].sort((a, b) => a - b)

// n 번째 회차의 날짜 (첫 회차가 0). 그 달에 없는 날(31일, 2월 29일)은 그 달의 마지막 날로 한다
export function nthDate(first: string, every: Every, n: number, days?: number[], anchorDay?: number): string {
  if (every === 'week' && days) {
    const at = offsets(first, days)
    return plusDays(first, Math.floor(n / at.length) * 7 + at[n % at.length])
  }
  const step = STEP[every]
  if (step) return plusDays(first, n * step)
  if (every === 'weekday') return nthWeekday(first, n)
  const [y, m, d] = parts(first)
  const month = m - 1 + n * (every === 'year' ? 12 : 1)
  const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate()
  return str(Date.UTC(y, month, Math.min(n ? anchorDay ?? d : d, last)))
}

// day 이후(그날 포함)의 첫 회차가 몇 번째인가
function firstFrom(first: string, every: Every, day: string, days?: number[], anchorDay?: number): number {
  if (day <= first) return 0
  const [y, m] = parts(first)
  const [ty, tm] = parts(day)
  const step = STEP[every]
  let n = every === 'week' && days ? Math.floor(dayGap(first, day) / 7) * offsets(first, days).length
    : step ? Math.floor(dayGap(first, day) / step)
    : every === 'weekday' ? Math.floor(dayGap(first, day) / 7) * 5  // 한 주에 다섯 번
    : every === 'year' ? ty - y : (ty - y) * 12 + tm - m
  while (nthDate(first, every, n, days, anchorDay) < day) n++
  return n
}

// 회차의 id — 일정 id 뒤에 그 회차의 날짜를 붙인다
const OCCURRENCE = /^(.+)@(\d{4}-\d{2}-\d{2})$/
export const occurrenceId = (id: string, date: string): string => `${id}@${date}`
export function parseOccurrence(id: string): { id: string; date: string } | null {
  const m = OCCURRENCE.exec(id)
  return m && { id: m[1], date: m[2] }
}

function occurrence<T extends Repeating>(t: T, date: string): T {
  const shift = dayGap(t.date!, date)
  return { ...t, id: occurrenceId(t.id, date), date, ...(t.endDate ? { endDate: plusDays(t.endDate, shift) } : {}) }
}

// 반복 일정을 from ~ to 에 걸치는 회차들로 바꾼다. 나머지는 그대로 둔다
export function expandRepeats<T extends Repeating>(all: T[], from: string, to: string): T[] {
  if (!all.some(t => t.every && t.date)) return all
  return all.flatMap(t => {
    if (!t.every || !t.date) return [t]
    const length = t.endDate && t.endDate > t.date ? dayGap(t.date, t.endDate) : 0
    const last = t.until && t.until < to ? t.until : to
    const out: T[] = []
    for (let n = firstFrom(t.date, t.every, plusDays(from, -length), t.days, t.anchorDay); ; n++) {
      const date = nthDate(t.date, t.every, n, t.days, t.anchorDay)
      if (date > last) return out
      if (!t.skip?.includes(date)) out.push(occurrence(t, date))
    }
  })
}

// 보이는 날짜만 펼친다. 연 보기는 날짜 목록이 없고, 자정을 넘긴 일정은 전날부터 필요하다.
export function visibleRepeats<T extends Repeating>(all: T[], days: string[], year: string): T[] {
  return expandRepeats(all, plusDays(days[0] ?? `${year}-01-01`, -1), days.at(-1) ?? `${year}-12-31`)
}

// id 로 찾기 — 회차의 id 면 그 회차를 만들어 준다. 없는 회차(건너뛰었거나 끝난 뒤)면 없다
export function findItem<T extends Repeating>(all: T[], id: string): T | undefined {
  const at = parseOccurrence(id)
  if (!at) return all.find(t => t.id === id)
  const series = all.find(t => t.id === at.id)
  return series?.every ? expandRepeats([series], at.date, at.date).find(t => t.id === id) : undefined
}

// 오늘이나 그 뒤의 가장 가까운 회차, 모두 지났으면 마지막 회차
export function nearestOccurrence<T extends Repeating>(t: T, today: string): T | undefined {
  if (!t.every || !t.date) return t
  const start = firstFrom(t.date, t.every, today, t.days, t.anchorDay)
  const ok = (d: string) => !t.skip?.includes(d) && !(t.until && d > t.until)
  const tries = (t.skip?.length ?? 0) + 1
  for (let n = start; n < start + tries; n++) {
    const d = nthDate(t.date, t.every, n, t.days, t.anchorDay)
    if (ok(d)) return occurrence(t, d)
  }
  const end = t.until ? Math.min(start, firstFrom(t.date, t.every, plusDays(t.until, 1), t.days, t.anchorDay)) : start
  for (let n = end - 1; n >= 0; n--) {
    const d = nthDate(t.date, t.every, n, t.days, t.anchorDay)
    if (ok(d)) return occurrence(t, d)
  }
  return undefined
}

// ── 회차 고치기·지우기 ──

// 고치거나 지울 범위 — 이 날만, 이 날부터 뒤로, 처음부터 모두
export type Scope = 'one' | 'after' | 'all'

const dropUndefined = <T extends object>(t: T): T =>
  Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)) as T

// 첫 회차를 옮기거나 주기를 바꾸면 건너뛰는 회차와 끝나는 날, 고른 요일들도 같은 차례로 옮긴다
function moveSeries<T extends Repeating>(t: T, date: string): Partial<Repeating> {
  const every = t.every!
  const gap = dayGap(t.date!, date)
  if (!gap) return { date }
  const days = t.days?.map(d => (((d + gap) % 7) + 7) % 7).sort((a, b) => a - b)
  const skip = t.skip?.map(d => nthDate(date, every, firstFrom(t.date!, every, d, t.days, t.anchorDay), days))
  return { date, days, skip, anchorDay: undefined, until: t.until && plusDays(t.until, gap) }
}

// 이 날 앞까지만 남긴다 — 남는 회차가 없으면 null
function endBefore<T extends Repeating>(t: T, date: string): T | null {
  return date <= t.date! ? null : dropUndefined({ ...t, until: plusDays(date, -1), skip: t.skip?.filter(d => d < date) })
}

// 회차 하나를 고친다. patch 의 날짜는 그 회차의 새 날짜다. 고친 뒤 그 회차를 가리키는 id 도 돌려준다.
// newId 는 따로 떼어 낼 때 쓰는 새 일정의 id. 바뀌는 것이 없으면 받은 목록을 그대로 돌려준다
export function editOccurrence<T extends Repeating>(all: T[], id: string, patch: Partial<T>, scope: Scope, newId: string): { all: T[]; id: string } {
  const at = parseOccurrence(id)
  const series = at && all.find(t => t.id === at.id)
  const occ = findItem(all, id)
  if (!series || !occ) return { all, id }
  if ((Object.keys(patch) as (keyof T)[]).every(k => patch[k] === occ[k])) return { all, id }
  const date = at.date
  const isFirst = date === series.date
  const next = dropUndefined({ ...occ, ...patch })
  const swap = (...made: (T | null)[]) => all.flatMap(t => (t.id === series.id ? made.filter((x): x is T => !!x) : [t]))

  if (scope === 'one') {
    const { every: _, days: _d, until: _u, skip: _s, anchorDay: _a, ...single } = next
    return { all: swap({ ...series, skip: [...(series.skip ?? []), date] }, { ...single, id: newId } as T), id: newId }
  }
  if (scope === 'after' && !isFirst) {
    const rest = { ...next, id: newId, skip: series.skip?.filter(d => d > date) }
    if (series.every === 'month' || series.every === 'year') {
      const day = series.anchorDay ?? parts(series.date!)[2]
      if (day !== parts(date)[2]) rest.anchorDay = day
    }
    const made = dropUndefined({ ...rest, ...moveSeries({ ...rest, date }, next.date!) })
    return { all: swap(endBefore(series, date), made), id: occurrenceId(newId, next.date!) }
  }
  // 모두 — 회차를 옮긴 만큼 처음 날짜도 옮긴다. 여러 날 일정이면 새 길이를 처음 회차에 맞춘다
  const first = plusDays(series.date!, dayGap(date, next.date!))
  const length = next.endDate ? dayGap(next.date!, next.endDate) : 0
  const moved = dropUndefined({
    ...next, id: series.id, ...moveSeries(series, first), endDate: length > 0 ? plusDays(first, length) : undefined,
  })
  const index = firstFrom(series.date!, series.every!, date, series.days, series.anchorDay)
  return { all: swap(moved), id: occurrenceId(series.id, nthDate(first, series.every!, index, moved.days, moved.anchorDay)) }
}

// 회차를 지운다
export function removeOccurrence<T extends Repeating>(all: T[], id: string, scope: Scope): T[] {
  const at = parseOccurrence(id)
  if (!at) return all
  return all.flatMap(t => {
    if (t.id !== at.id) return [t]
    if (scope === 'all') return []
    if (scope === 'one') return [{ ...t, skip: [...(t.skip ?? []), at.date] }]
    const left = endBefore(t, at.date)
    return left ? [left] : []
  })
}

// 반복을 켜거나, 주기를 바꾸거나, 끈다 — 이 회차부터 뒤로만 바뀐다 (지난 회차는 그대로 남는다).
// pick 은 매주 반복에서 고른 요일들. 이 회차의 요일을 뺐으면 그 뒤로 가장 가까운 고른 요일에서 시작한다
export function setRepeat<T extends Repeating>(all: T[], id: string, every: Every | undefined, newId: string, pick?: number[]): { all: T[]; id: string } {
  const item = findItem(all, id)
  if (!item?.date) return { all, id }
  const picked = every === 'week' && pick?.length ? [...new Set(pick)].sort((a, b) => a - b) : [dowOf(item.date)]
  const before = item.days ?? [dowOf(item.date)]
  if (item.every === every && picked.join() === before.join()) return { all, id }
  const at = parseOccurrence(id)
  const { every: _, days: _d, until, skip, anchorDay: _a, ...plain } = item
  const series = at && all.find(t => t.id === at.id)!
  const past = series ? endBefore(series, item.date) : null
  const own = past ? newId : at?.id ?? id
  const shift = Math.min(...picked.map(d => (d - dowOf(item.date!) + 7) % 7))
  const date = plusDays(item.date, shift)
  // 요일만 바꾸면 건너뛴 회차는 그대로 건너뛴다 — 따로 떼어 고친 것이 겹쳐 나오지 않게
  const kept = item.every === 'week' && every === 'week' ? skip?.filter(d => d >= date) : undefined
  const made = dropUndefined({
    ...plain, id: own, date, endDate: item.endDate && plusDays(item.endDate, shift),
    ...(every ? { every, days: picked.length > 1 ? picked : undefined, until: until && until < date ? date : until, skip: kept?.length ? kept : undefined } : {}),
  }) as T
  return {
    all: all.flatMap(t => (t.id === (at?.id ?? id) ? (past ? [past, made] : [made]) : [t])),
    id: every ? occurrenceId(own, date) : own,
  }
}

// 반복이 끝나는 날을 정하거나 없앤다 — 회차가 아니라 일정 전체의 것이다
export function setUntil<T extends Repeating>(all: T[], id: string, until: string | undefined): T[] {
  const own = parseOccurrence(id)?.id ?? id
  return all.map(t => (t.id === own && t.every && t.until !== until ? dropUndefined({ ...t, until }) : t))
}
