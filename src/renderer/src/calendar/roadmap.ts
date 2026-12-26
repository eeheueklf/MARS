import type { Goal, Mark, Tier } from '../types/goal'
import type { Todo } from '../types/todo'
import { addDays, daysBetween } from '../utils/date'
import { lastDayOf, sumMinutes } from './model'

// 로드맵의 규칙 — 화면(RoadmapPage·GoalChart)과 나눠 두어 test/ 에서 바로 시험한다

// 목표를 몇 개까지 두나 — 넘치면 하나를 지워야 더할 수 있다 (방향이 흐려지지 않게)
export const MAX: Record<Tier, number> = { direction: 1, life: 1, years: 3, now: 3 }

export const inTier = (goals: Goal[], tier: Tier): Goal[] => goals.filter(g => g.tier === tier)

// 적은 글자를 숫자로 — 쉼표는 빼고 읽는다. 비었으면 null, 숫자가 아니면 undefined
export function readNumber(text: string): number | null | undefined {
  const s = text.replace(/[,\s]/g, '')
  if (!s) return null
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : undefined
}

export const current = (g: Goal): number | undefined => g.log?.at(-1)?.value

// 줄마다 놓인 목표 (없으면 undefined) — 줄이 적혀 있지 않은 것은 빈 줄에 차례로
export function inRows(goals: Goal[], tier: 'years' | 'now'): (Goal | undefined)[] {
  const list = inTier(goals, tier)
  const rows = Array.from({ length: MAX[tier] }, (_, i) => list.find(g => g.row === i))
  for (const g of list) if (!rows.includes(g) && rows.includes(undefined)) rows[rows.indexOf(undefined)] = g
  return rows
}

// 새 목표를 더한다 — 이름이 비었거나 자리가 없으면 그대로
export function addGoal(goals: Goal[], id: string, tier: Tier, text: string, row?: number): Goal[] {
  const name = text.trim()
  if (!name || inTier(goals, tier).length >= MAX[tier]) return goals
  return [...goals, { id, tier, text: name, ...(row === undefined ? {} : { row }) }]
}

// 방향 문장을 적는다 — 비우면 지운다
export function setDirection(goals: Goal[], id: string, text: string): Goal[] {
  const name = text.trim()
  const old = inTier(goals, 'direction')[0]
  if ((old?.text ?? '') === name) return goals
  if (!old) return addGoal(goals, id, 'direction', name)
  return name ? goals.map(g => g === old ? { ...g, text: name } : g) : goals.filter(g => g !== old)
}

// 지금 숫자를 적는다 — 오늘 것은 하나만 남긴다. 비우면(null) 마지막 기록을 지운다 (잘못 적은 것을 무르게)
export function setCurrent(g: Goal, value: number | null, today: string): Goal {
  const log = g.log ?? []
  if (value === null) return log.length ? { ...g, log: log.slice(0, -1) } : g
  if (value === current(g)) return g
  return { ...g, log: [...log.filter(m => m.date < today), { date: today, value }] }
}

// 목표까지 온 만큼 (0 ~ 1, 넘기면 1보다 크다). 숫자가 없으면 null.
// 처음 숫자보다 목표가 작으면 줄여 가는 목표다 (몸무게 72 → 65) — 줄어든 만큼으로 센다
export function shareAt(g: Goal, value: number): number | null {
  const first = g.log?.[0]?.value
  if (g.target === undefined || first === undefined) return null
  if (g.target < first) return Math.max(0, (first - value) / (first - g.target))
  return g.target === 0 ? 1 : value / g.target
}
export const share = (g: Goal): number | null => {
  const v = current(g)
  return v === undefined ? null : shareAt(g, v)
}

export type Step = { at: number; done: boolean; date?: string; part: number }

// 목표까지의 단계 — 10%, 25%, 50%, 100% 자리의 숫자 (정수 목표면 정수로 맞추고, 겹치면 뺀다).
// 실제 숫자가 닿아 있어야 열린 것이다. date 는 닿은 날 (첫 기록부터 넘어 있었으면 언제인지 몰라 비운다),
// part 는 앞 단계에서 이 단계까지 온 만큼 (0 ~ 1)
export function stepsOf(g: Goal): Step[] {
  const log = g.log ?? []
  const target = g.target
  if (target === undefined) return []
  const first = log[0]?.value
  const down = first !== undefined && target < first
  const base = down ? first : 0
  const round = (n: number) => Number.isInteger(target) ? Math.round(n) : Number(n.toPrecision(2))
  const at = [...new Set([0.1, 0.25, 0.5].map(f => round(base + (target - base) * f)).concat(target))].filter(n => n !== base)
  const now = current(g)
  const reached = (v: number, n: number) => down ? v <= n : v >= n
  return at.map((n, i) => {
    const prev = i ? at[i - 1] : base
    const done = now !== undefined && reached(now, n)
    const from = log.findLastIndex(m => !reached(m.value, n)) + 1
    const part = done ? 1 : now === undefined ? 0 : Math.max(0, (now - prev) / (n - prev))
    return { at: n, done, part, ...(done && from > 0 ? { date: log[from].date } : {}) }
  })
}

const PACE_DAYS = 28        // 이만큼의 기록으로 속도를 잰다
const MAX_AHEAD = 365 * 2   // 이보다 먼 날은 어림해도 뜻이 없다

// 그날의 값 — 두 기록 사이면 이은 선 위의 값
function valueOn(log: Mark[], date: string): number {
  const i = log.findIndex(m => m.date >= date)
  const b = log[i]
  if (b.date === date || i === 0) return b.value
  const a = log[i - 1]
  return a.value + (b.value - a.value) * daysBetween(a.date, date) / daysBetween(a.date, b.date)
}

// 최근 속도로 가면 목표에 닿는 날 — 기록이 네 주보다 짧거나, 오래 고치지 않았거나, 목표 쪽으로 가고 있지 않으면 null
export function reachDate(g: Goal, today: string): string | null {
  const log = g.log ?? []
  const last = log.at(-1)
  if (!last || g.target === undefined) return null
  const from = addDays(last.date, -PACE_DAYS)
  if (log[0].date > from || daysBetween(last.date, today) > PACE_DAYS) return null
  const left = g.target - last.value
  const rate = (last.value - valueOn(log, from)) / PACE_DAYS
  if (!left || rate * left <= 0) return null
  const days = Math.ceil(left / rate)
  const date = addDays(last.date, Math.min(days, MAX_AHEAD + 1))
  return days <= MAX_AHEAD && date > today ? date : null
}

// 세로축의 눈금 — 1·2·2.5·5 × 10ⁿ 간격으로 네 칸 안팎 (적어도 한 칸)
export function ticks(min: number, max: number): number[] {
  const raw = (max - min || 1) / 4
  const unit = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].find(n => n * unit >= raw)! * unit
  const list: number[] = []
  for (let i = Math.floor(min / step); ; i++) {
    list.push(Number((i * step).toPrecision(12)))
    if (i * step >= max && list.length > 1) return list
  }
}

// 가로축의 눈금 — 매달 1일. 많으면 몇 달씩 건너뛰어 여덟 개를 넘기지 않는다
export function monthStarts(from: string, to: string): string[] {
  const list: string[] = []
  let [y, m] = from.split('-').map(Number)
  for (;;) {
    const day = `${y}-${String(m).padStart(2, '0')}-01`
    if (day > to) break
    if (day >= from) list.push(day)
    if (++m > 12) { m = 1; y++ }
  }
  const every = Math.ceil(list.length / 8)
  return list.filter((_, i) => i % every === 0)
}

// ── 일정과 목표 잇기 ──

export const projectsOf = (t: Todo): string[] => [...new Set(t.work?.map(w => w.project))]

// 프로젝트째로 이어 둔 목표
export const goalOfProject = (goals: Goal[], project: string): Goal | undefined => goals.find(g => g.projects?.includes(project))

// 일정이 닿아 있는 목표 — 직접 고른 것이 먼저, 없으면(고른 목표를 지웠을 때도) 코딩 작업은 그 프로젝트의 목표
export function goalOf(t: Todo, goals: Goal[]): Goal | undefined {
  if (t.goal === '') return undefined
  return goals.find(g => g.id === t.goal) ?? projectsOf(t).map(p => goalOfProject(goals, p)).find(g => !!g)
}

// 일정에 적을 값 — 목표를 빼는데 프로젝트로도 이어져 있으면 '뺐다'고 적어 둔다
export function goalPatch(t: Todo, goals: Goal[], id: string | undefined): Pick<Todo, 'goal'> {
  return { goal: id ?? (goalOf({ ...t, goal: undefined }, goals) ? '' : undefined) }
}

// 프로젝트를 목표에 잇는다 — 한 프로젝트는 한 목표에만. id 가 없으면 잇던 것을 푼다
export function linkProject(goals: Goal[], project: string, id: string | undefined): Goal[] {
  return goals.map(g => {
    const rest = (g.projects ?? []).filter(p => p !== project)
    const projects = g.id === id ? [...rest, project] : rest
    if (projects.length === (g.projects?.length ?? 0) && g.id !== id) return g
    return { ...g, projects: projects.length ? projects : undefined }
  })
}

export type Linked = { items: Todo[]; minutes: number }

// from ~ to 의 일정과 할 일을 닿아 있는 목표마다 모은다 (목표가 없는 것은 '' 에). 반복 일정은 펼쳐서 줄 것.
// 매일 반복과 하위 할 일은 뺀다. 시간은 겹치면 한 번만 센다
export function linkedItems(todos: Todo[], goals: Goal[], from: string, to: string): Map<string, Linked> {
  const keyOf = (t: Todo) => goalOf(t, goals)?.id ?? ''
  const minutes = sumMinutes(todos, from, to, t => [keyOf(t)])
  const map = new Map<string, Linked>()
  const shown = todos.filter(t => t.date && t.date <= to && lastDayOf(t)! >= from && !t.repeat && !t.parentId)
  for (const t of shown.sort((a, b) => a.date!.localeCompare(b.date!) || (a.start ?? '').localeCompare(b.start ?? ''))) {
    const key = keyOf(t)
    if (!map.has(key)) map.set(key, { items: [], minutes: Math.round(minutes.get(key) ?? 0) })
    map.get(key)!.items.push(t)
  }
  return map
}
