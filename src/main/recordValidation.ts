import { EVERY } from '../shared/repeat'

// 디스크에서 온 값은 화면과 알림에 넘기기 전에 검사한다. 예전 기록에 없던 선택 항목은 허용한다.
type Row = Record<string, unknown>
type Check = (v: unknown) => boolean
const row = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown): v is string => typeof v === 'string'
const date = (v: unknown) => text(v) && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v)
  && new Date(v).toISOString().slice(0, 10) === v
const optional = (v: unknown, check: Check) => v === undefined || check(v)
const list = (v: unknown, check: Check) => Array.isArray(v) && v.every(check)
const named = (v: unknown): v is Row => row(v) && text(v.id) && !!v.id
const every = (v: unknown) => EVERY.some(e => e === v)
const days = (v: unknown) => list(v, n => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 6)
const area = (v: unknown) => v === 'money' || v === 'me' || v === 'people'

export function validTodo(t: unknown): boolean {
  if (!named(t) || !text(t.text) || typeof t.done !== 'boolean') return false
  const r = t.repeat
  return (t.every === undefined || (every(t.every) && date(t.date))) && optional(t.days, days)
    && optional(t.kind, kind => kind === 'task' || kind === 'event')
    && optional(t.anchorDay, d => typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= 31)
    && (r === undefined || r === 'daily' || (row(r) && every(r.every) && date(r.from) && optional(r.days, days) && optional(r.until, date)))
    && ['date', 'until', 'endDate'].every(k => optional(t[k], date))
    && ['start', 'end', 'parentId', 'color', 'goal'].every(k => optional(t[k], text))
    && ['skip', 'completedDates'].every(k => optional(t[k], v => list(v, date)))
    && optional(t.items, v => list(v, text))
    && optional(t.work, v => list(v, p => row(p) && text(p.name) && text(p.project) && optional(p.url, text)))
}

function goal(g: unknown): boolean {
  if (!named(g) || !area(g.area) || !text(g.name) || !row(g.plan)) return false
  const p = g.plan
  return text(p.until) && /^\d{4}-(0[1-9]|1[0-2])$/.test(p.until)
    && (p.kind === 'date' ? Number.isInteger(p.nth) && Number.isInteger(p.dow)
      : text(p.unit) && (p.kind === 'sum' ? Number.isFinite(p.per)
        : p.kind === 'change' && [p.from, p.to, p.hold].every(Number.isFinite)
          && optional(p.steps, s => row(s) && Object.values(s).every(Number.isFinite))))
    && optional(g.from, date) && optional(g.ended, date)
    && ['why', 'when', 'then', 'lite', 'link'].every(k => optional(g[k], text))
    && optional(g.log, v => list(v, m => row(m) && date(m.date) && Number.isFinite(m.value)))
}

export const recordChecks: Record<string, Check> = {
  'todos.json': validTodo,
  'notes.json': n => named(n) && text(n.content) && text(n.createdAt) && optional(n.title, text),
  'journals.json': j => named(j) && date(j.date) && text(j.content),
  'wiki.json': n => named(n) && (n.type === 'doc' || n.type === 'folder') && text(n.title) && text(n.updatedAt)
    && (n.parentId === null || text(n.parentId)) && optional(n.content, text) && Number.isFinite(n.order),
  'roadmap.json': m => named(m) && /^\d{4}$/.test(String(m.id)) && list(m.goals, goal)
    && optional(m.light, v => list(v, date))
    && optional(m.carry, v => list(v, c => row(c) && text(c.from) && text(c.to)))
    && optional(m.notes, v => list(v, n => row(n) && date(n.date) && ['helped', 'blocked', 'change'].every(k => optional(n[k], text)))),
  'board.json': t => named(t) && text(t.year) && [t.x, t.y, t.w, t.turn, t.z].every(Number.isFinite)
    && optional(t.text, text) && optional(t.photo, text) && optional(t.area, area) && optional(t.ratio, Number.isFinite),
}
