import { Note } from './note'
import { Journal } from './journal'
import { WikiNode } from './wiki'
import { UsageByDay } from './claudeUsage'
import { ActivityProposal } from './activity'

export interface Todo {
  id: string
  text: string
  done: boolean
  date?: string
  week?: string  // 예전 주간 할 일 (그 주 일요일). 시작할 때 그 주 기간 메모로 옮겨지고 지워진다
  repeat?: 'daily'
  completedDates?: string[]
  stopped?: boolean
  skipped?: boolean
  parentId?: string
  kind?: 'task' | 'event'
  // 시간 — 일정은 start 가 없으면 종일, 할 일은 start 가 있으면 시간표에 블록으로 (타임 블로킹)
  start?: string    // 'HH:MM'
  end?: string      // 'HH:MM'
  endDate?: string  // 일정 전용: 여러 날 일정의 마지막 날 'YYYY-MM-DD' (date 부터 이어짐)
  color?: string    // 일정 전용
}

// 날짜 지정 — 예전 week 키는 지운다. 값을 undefined 로 두지 않고 키를 지운다 (Firestore 는 undefined 필드를 거부)
export function withDate(t: Todo, date: string): Todo {
  const { week: _week, ...rest } = t
  return { ...rest, date }
}


// 부분 수정 — patch 에서 undefined 로 준 키는 지운다
export function patchTodo(t: Todo, patch: Partial<Todo>): Todo {
  const next: Record<string, unknown> = { ...t, ...patch }
  for (const [k, v] of Object.entries(patch)) if (v === undefined) delete next[k]
  return next as unknown as Todo
}

// 일정 색 — 고르지 않은 일정(color 없음)은 첫 번째(파랑). 캘린더와 사이드바가 같이 쓴다
export const EVENT_COLORS = ['#5b8def', '#e5484d', '#f0883e', '#e0b33a', '#3fae74', '#9061d6', '#8b919a']
export const DEFAULT_EVENT_COLOR = EVENT_COLORS[0]
// 예전 팔레트로 저장된 색 → 지금 팔레트의 같은 자리 색
const LEGACY_COLORS: Record<string, string> = {
  '#eb5757': '#e5484d', '#f2994a': '#f0883e', '#e2b33c': '#e0b33a',
  '#4caf7d': '#3fae74', '#9b6dd6': '#9061d6', '#8a8a8a': '#8b919a',
}
export const eventColor = (t: Todo) => (t.color && (LEGACY_COLORS[t.color] ?? t.color)) ?? DEFAULT_EVENT_COLOR

// 할 일 목록 → 캘린더로 끌 때 쓰는 dataTransfer 형식 (값은 할 일 id)
export const TODO_DRAG_TYPE = 'application/x-mars-todo'

declare global {
  interface Window {
    api: {
      loadTodos: () => Promise<Todo[]>
      saveTodos: (todos: Todo[]) => Promise<void>
      loadNotes: () => Promise<Note[]>
      saveNotes: (notes: Note[]) => Promise<void>
      loadJournals: () => Promise<Journal[]>
      saveJournals: (journals: Journal[]) => Promise<void>
      loadWiki: () => Promise<WikiNode[]>
      saveWiki: (nodes: WikiNode[]) => Promise<void>
      onUpdateAvailable: (cb: () => void) => void
      onUpdateDownloaded: (cb: () => void) => void
      installUpdate: () => Promise<void>
      clearAllData: () => Promise<boolean>
      loadClaudeUsage: () => Promise<UsageByDay>
      loadActivityProposals: () => Promise<ActivityProposal[]>
      resolveActivityProposal: (id: string, action: 'accepted' | 'dismissed') => Promise<void>
      getActivityEnabled: () => Promise<boolean>
      setActivityEnabled: (enabled: boolean) => Promise<boolean>
      onDataChanged: (cb: (key: 'todos' | 'notes' | 'journals' | 'wiki' | 'all' | 'activity') => void) => () => void
      getAutoLaunch: () => Promise<boolean>
      setAutoLaunch: (enabled: boolean) => Promise<boolean>
      openExternalUrl: (url: string) => Promise<void>
      startGoogleAuthServer: () => Promise<number>
      onAuthCallback: (cb: (payload: { code: string; state: string }) => void) => () => void
    }
  }
}
