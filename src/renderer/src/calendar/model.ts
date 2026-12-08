import { Todo } from '../types/todo'
import { parseTime, formatMinutes, addDays, weekStartStr } from '../utils/date'
import { layoutDay, Placed } from './layout'

export const DAY_MINUTES = 24 * 60
export const DEFAULT_DURATION = 60
export const DRAFT_ID = '__draft__'
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

// 제목을 입력받는 중인 새 일정 (start 가 없으면 종일)
export interface Draft {
  date: string
  start?: number
  end?: number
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
  for (const d of days) out[d].allDay.sort((a, b) => Number(b.kind === 'event') - Number(a.kind === 'event'))
  return out
}

// 월 보기에 그릴 날짜들 — 첫 주 일요일부터 마지막 주 토요일까지
export function monthCells(anchor: string): string[] {
  const first = anchor.slice(0, 8) + '01'
  const d = new Date(first + 'T00:00:00')
  const lastOfMonth = formatDateOnly(new Date(d.getFullYear(), d.getMonth() + 1, 0))
  const cells: string[] = []
  for (let c = weekStartStr(first); c <= lastOfMonth || cells.length % 7 !== 0; c = addDays(c, 1)) cells.push(c)
  return cells
}

export function shiftMonth(anchor: string, n: number): string {
  const d = new Date(anchor + 'T00:00:00')
  return formatDateOnly(new Date(d.getFullYear(), d.getMonth() + n, 1))
}

function formatDateOnly(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
