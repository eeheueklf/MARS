import { Note } from './note'
import { Journal } from './journal'
import { WikiNode } from './wiki'
import { PlannerData } from './planner'
import { UsageByDay } from './claudeUsage'
import { ActivityProposal, LiveActivity } from './activity'

export interface Todo {
  id: string
  text: string
  done: boolean
  date?: string
  repeat?: 'daily'
  completedDates?: string[]
  skipped?: boolean
  parentId?: string
  kind?: 'task' | 'event'
  // 시간 — 일정은 start 가 없으면 종일, 할 일은 start 가 있으면 시간표에 블록으로 (타임 블로킹)
  start?: string    // 'HH:MM'
  end?: string      // 'HH:MM'
  endDate?: string  // 일정 전용: 여러 날 일정의 마지막 날 'YYYY-MM-DD' (date 부터 이어짐)
  color?: string    // 일정, 그리고 시간을 잡은 할 일 (할 일은 고르지 않으면 회색)
}

export function withDate(t: Todo, date: string): Todo {
  return { ...t, date }
}

// 부분 수정 — patch 에서 undefined 로 준 키는 지운다
export function patchTodo(t: Todo, patch: Partial<Todo>): Todo {
  const next: Record<string, unknown> = { ...t, ...patch }
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete next[k]
  return next as unknown as Todo
}

// 일정 색 — 고르지 않은 일정(color 없음)은 첫 번째(파랑). 캘린더와 사이드바가 같이 쓴다
// 파랑·분홍 둘·초록·보라는 플래너의 활동 색 (코딩·운동·식사·게임·공부), 주황·노랑·회색은 그대로
export const EVENT_COLORS = ['#BBC9E2', '#F7A3A7', '#E7B5BF', '#f0883e', '#e0b33a', '#CAE0B8', '#BCADCD', '#8b919a']
export const DEFAULT_EVENT_COLOR = EVENT_COLORS[0]
// 예전 팔레트로 저장된 색 → 지금 팔레트의 비슷한 색
const LEGACY_COLORS: Record<string, string> = {
  '#5b8def': '#BBC9E2',
  '#e5484d': '#F7A3A7', '#eb5757': '#F7A3A7',
  '#3fae74': '#CAE0B8', '#4caf7d': '#CAE0B8',
  '#9061d6': '#BCADCD', '#9b6dd6': '#BCADCD',
  '#f2994a': '#f0883e', '#e2b33c': '#e0b33a', '#8a8a8a': '#8b919a',
}
// 고른 색 (팔레트의 원래 색) — 일정은 고르지 않으면 첫 색, 할 일은 시간을 잡고 색을 골랐을 때만 있다
export function colorKey(t: Todo): string | undefined {
  const c = t.color && (LEGACY_COLORS[t.color] ?? t.color)
  return t.kind === 'event' ? c || DEFAULT_EVENT_COLOR : t.start ? c || undefined : undefined
}
// 화면에 그릴 색 — 팔레트 색은 설정에서 바꿀 수 있어서 CSS 변수로 그린다 (hooks/usePalette.ts 가 채운다)
export function shownColor(c: string): string {
  const i = EVENT_COLORS.indexOf(c)
  return i < 0 ? c : `var(--pal-${i})`
}
export const eventColor = (t: Todo) => shownColor(colorKey(t) ?? DEFAULT_EVENT_COLOR)
// 시간을 잡은 할 일의 색 — 고르지 않았으면 없다 (회색으로 그린다)
export const taskColor = (t: Todo) => { const c = colorKey(t); return c && shownColor(c) }
// 목록·칩에 찍는 색 표시 — 일정은 제 색, 할 일은 고른 색이나 회색
export const markColor = (t: Todo) => t.kind === 'event' ? eventColor(t) : taskColor(t) ?? 'var(--c-muted)'

// 할 일 목록 → 캘린더로 끌 때 쓰는 dataTransfer 형식 (값은 할 일 id)
export const TODO_DRAG_TYPE = 'application/x-mars-todo'

// 화면 테마 — 시스템 따라 / 밝게 / 어둡게 (main/theme.ts)
export type ThemeSource = 'system' | 'light' | 'dark'

declare global {
  interface Window {
    api: {
      loadTodos: () => Promise<Todo[]>
      saveTodos: (todos: Todo[]) => Promise<void>
      loadNotes: () => Promise<Note[]>
      saveNotes: (notes: Note[]) => Promise<void>
      loadJournals: () => Promise<Journal[]>
      saveJournals: (journals: Journal[]) => Promise<void>
      loadPlanner: () => Promise<PlannerData>
      savePlanner: (data: PlannerData) => Promise<void>
      loadWiki: () => Promise<WikiNode[]>
      saveWiki: (nodes: WikiNode[]) => Promise<void>
      loadColors: () => Promise<Record<string, string>>
      saveColors: (colors: Record<string, string>) => Promise<void>
      onUpdateAvailable: (cb: () => void) => void
      onUpdateDownloaded: (cb: () => void) => void
      installUpdate: () => Promise<void>
      clearAllData: () => Promise<boolean>
      loadClaudeUsage: () => Promise<UsageByDay>
      loadActivityProposals: () => Promise<ActivityProposal[]>
      resolveActivityProposal: (id: string, action: 'accepted' | 'dismissed') => Promise<void>
      getActivityEnabled: () => Promise<boolean>
      setActivityEnabled: (enabled: boolean) => Promise<boolean>
      getActivityDays: () => Promise<number>
      setActivityDays: (days: number) => Promise<number>
      getLiveActivity: () => Promise<LiveActivity | null>
      onLiveActivity: (cb: (live: LiveActivity | null) => void) => () => void
      viewFolder: string | null  // 보기 전용으로 읽는 다른 PC 의 기록 폴더 (아니면 null)
      chooseViewFolder: () => Promise<void>
      clearViewFolder: () => Promise<void>
      onDataChanged: (cb: (key: 'activity' | 'records') => void) => () => void
      getTheme: () => Promise<ThemeSource>
      setTheme: (source: ThemeSource) => Promise<ThemeSource>
      getAutoLaunch: () => Promise<boolean>
      setAutoLaunch: (enabled: boolean) => Promise<boolean>
    }
  }
}
