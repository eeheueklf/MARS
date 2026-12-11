import type { Todo } from './todo'
import type { ActivityId } from '../../../shared/i18n'

export type ActivityType = ActivityId

export interface Activity {
  id: ActivityType
  color: string
}

export const ACTIVITIES: Activity[] = [
  { id: 'study',    color: '#BCADCD' },
  { id: 'exercise', color: '#F7A3A7' },
  { id: 'meal',     color: '#E7B5BF' },
  { id: 'coding',   color: '#BBC9E2' },
  { id: 'gaming',   color: '#CAE0B8' },
]


export interface DayBlocks {
  actual: Record<string, ActivityType>
  memos?: Record<string, string>
}

export type PlannerData = Record<string, DayBlocks>

// 10분 칸의 이름 — 분(0–1430) → 'HH:MM'
export const cellKey = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// 하루에 칠한 칸들을 같은 활동이 이어진 구간(분)으로 묶는다 — 시작 순
export function activityRuns(actual: DayBlocks['actual']): Array<{ act: string; start: number; end: number }> {
  const runs: Array<{ act: string; start: number; end: number }> = []
  for (const key of Object.keys(actual).sort()) {
    const [h, m] = key.split(':').map(Number)
    const t = h * 60 + m
    const last = runs[runs.length - 1]
    if (last && last.end === t && last.act === actual[key]) last.end = t + 10
    else runs.push({ act: actual[key], start: t, end: t + 10 })
  }
  return runs
}

// 플래너 기록 → 달력의 완료한 시간 블록 (코딩 작업 제안을 확정했을 때와 같은 모양).
// 같은 활동이 이어진 10분 칸은 한 블록으로 묶고 그 활동의 색을 입힌다. 시간별 메모는 그 시간과 가장 많이 겹치는 블록
// (같으면 더 긴 블록) 이름 뒤에 붙이고, 겹치는 블록이 없으면 메모만으로 1시간짜리 블록을 만든다.
// id 는 날짜·시작 시각으로 정해서, 다시 옮겨도 같은 블록이 또 생기지 않는다. 활동 이름(labels)은 지금 언어의 것 (shared/i18n.ts).
export function plannerToBlocks(data: PlannerData, labels: Record<ActivityType, string>): Todo[] {
  const hhmm = cellKey
  const out: Todo[] = []

  for (const date of Object.keys(data).sort()) {
    const { actual = {}, memos = {} } = data[date] ?? {}
    const day: Array<{ act: string | null; start: number; end: number; notes: string[] }> =
      activityRuns(actual).map(r => ({ ...r, notes: [] }))

    for (const hour of Object.keys(memos).sort()) {
      const text = memos[hour].trim()
      if (!text) continue
      const from = Number(hour) * 60
      const to = from + 60
      const overlap = (b: { start: number; end: number }) => Math.min(b.end, to) - Math.max(b.start, from)
      const best = day
        .filter(b => b.act && overlap(b) > 0)
        .sort((a, b) => overlap(b) - overlap(a) || (b.end - b.start) - (a.end - a.start) || a.start - b.start)[0]
      if (best) best.notes.push(text)
      else day.push({ act: null, start: from, end: to, notes: [text] })
    }

    for (const b of day.sort((a, b) => a.start - b.start)) {
      const activity = ACTIVITIES.find(a => a.id === b.act)
      const label = b.act && (activity ? labels[activity.id] : b.act)
      out.push({
        id: `planner-${date}-${hhmm(b.start).replace(':', '')}${b.act ? '' : '-memo'}`,
        text: [label, ...b.notes].filter(Boolean).join(' · '),
        date, start: hhmm(b.start), end: hhmm(b.end), done: true,
        ...(activity ? { color: activity.color } : {}),
      })
    }
  }
  return out
}
