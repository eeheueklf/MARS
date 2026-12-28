import { type Repeating, expandRepeats, plusDays } from '../shared/repeat'
import { validTodo } from './recordValidation'

// 일정 시작 전 알림 — 언제 무엇을 알릴지 (Electron 없이 test/ 에서 바로 시험). 띄우는 것은 notify.ts

type Item = Repeating & { text?: string; kind?: string; start?: string; end?: string }

export type Reminder = { id: string; title: string; start: string; end?: string; minutesLeft: number }

const at = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime()

// (last, now] 사이에 알릴 시각(시작 before 분 전)이 지난 일정. 이미 시작한 것은 알리지 않는다 (PC 가 잠들었다 깬 뒤 등).
// 시작이 before 분도 안 남았을 때 새로 만든 일정도 알리지 않는다 — 알릴 시각이 이미 last 앞에 있다
export function dueReminders(todos: unknown[], before: number, last: number, now: number, today: string): Reminder[] {
  if (before <= 0) return []
  const lead = before * 60_000
  return expandRepeats(todos.filter(validTodo) as Item[], today, plusDays(today, 1)).flatMap(t => {
    if (t.kind !== 'event' || !t.date || !t.start) return []
    const start = at(t.date, t.start)
    if (!(start > now && start - lead > last && start - lead <= now)) return []
    return [{ id: t.id, title: t.text ?? '', start: t.start, end: t.end, minutesLeft: Math.ceil((start - now) / 60_000) }]
  })
}
