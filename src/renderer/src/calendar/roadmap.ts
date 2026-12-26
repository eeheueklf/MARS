import type { Goal, Mark, Tier } from '../types/goal'
import { addDays, daysBetween } from '../utils/date'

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

// 새 목표를 더한다 — 이름이 비었거나 자리가 없으면 그대로. '지금' 목표에는 안 쓰는 색을 준다
export function addGoal(goals: Goal[], id: string, tier: Tier, text: string): Goal[] {
  const name = text.trim()
  const list = inTier(goals, tier)
  if (!name || list.length >= MAX[tier]) return goals
  const slot = [0, 1, 2].find(n => !list.some(g => g.slot === n))
  return [...goals, { id, tier, text: name, ...(tier === 'now' ? { slot } : {}) }]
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

// 이름표가 겹치지 않게 세로 자리를 벌린다 — 위에서부터 gap 만큼, 아래(max)를 넘으면 되밀어 올린다. 받은 차례대로 돌려준다
export function spread(ys: number[], gap: number, max: number): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b])
  const out = [...ys]
  order.forEach((i, n) => { if (n) out[i] = Math.max(out[i], out[order[n - 1]] + gap) })
  let limit = max
  for (const i of [...order].reverse()) {
    out[i] = Math.min(out[i], limit)
    limit = out[i] - gap
  }
  return out
}
