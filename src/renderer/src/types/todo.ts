import type { Note } from './note'
import type { Journal } from './journal'
import type { WikiNode } from './wiki'
import type { BoardItem, Roadmap } from './goal'
import type { Every } from '../../../shared/repeat'
import type { ActivityProposal, ClaudeHealth, GithubStatus, LiveActivity, UsageByDay } from '../../../shared/claude'
import type { Settings, SettingsPatch } from '../../../shared/settings'

// 할 일의 반복 — 회차는 기록에 두지 않는다. 오늘 할 차례인지만 보고, 한 날은 completedDates 에 남긴다
export interface TodoRepeat {
  every: Every
  days?: number[]   // 매주 반복에서 고른 요일들 (일정의 days 와 같다)
  from: string      // 첫 회차 'YYYY-MM-DD'
  until?: string    // 끝나는 날 (없으면 끝없이)
  ended?: boolean   // 지웠다 — 한 날의 기록만 남아 있다
}

export interface Todo {
  id: string
  text: string
  done: boolean
  date?: string
  repeat?: 'daily' | TodoRepeat  // 'daily' 는 예전에 저장한 매일 반복 (hooks/todoOps.ts 의 repeatOf 로 읽는다)
  completedDates?: string[]      // 반복 할 일을 한 날들
  parentId?: string
  kind?: 'task' | 'event'
  // 시간 — 일정은 start 가 없으면 종일, 할 일은 start 가 있으면 시간표에 블록으로 (타임 블로킹)
  start?: string    // 'HH:MM'
  end?: string      // 'HH:MM'
  endDate?: string  // 일정 전용: 여러 날 일정의 마지막 날 'YYYY-MM-DD' (date 부터 이어짐)
  every?: Every     // 일정 전용: 매주·매월·매년 반복 — 회차는 보일 때 펼친다 (shared/repeat.ts)
  anchorDay?: number
  days?: number[]   // 매주 반복에서 고른 요일들 (0 일요일 ~ 6 토요일, 둘 이상일 때만)
  until?: string    // 반복이 끝나는 날 'YYYY-MM-DD' (없으면 끝없이)
  skip?: string[]   // 건너뛰는 회차의 날짜들
  dday?: boolean    // 일정 전용: 사이드바에 며칠 남았는지 보인다
  items?: string[]  // 일정 전용: 하위 항목의 이름들 — 체크 없이 적어만 둔다 (체크하는 하위 할 일은 parentId)
  color?: string    // 일정, 그리고 시간을 잡은 할 일 (고르지 않으면 defaultColor)
  goal?: string     // 이 일정을 넣은 로드맵 목표나 주간 점검 (calendar/goalEvents.ts)
  work?: ActivityProposal['parts']  // 코딩 작업 제안을 확정한 블록 — 그 시간에 한 일들 (이름과 프로젝트)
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

// 일정 색 — 한 톤으로 맞춘 파스텔 아홉 가지 (회색·파랑·빨강·노랑·초록·분홍·주황·보라·장미 — 처음 이름이 붙은 다섯 색이 앞). 캘린더와 사이드바가 같이 쓴다.
// 고르지 않은 일정(color 없음)은 둘째(파랑), 로드맵에서 넣은 일정은 마지막(장미), 시간을 잡은 할 일은 첫째(회색 — 푸른 기 없는 중성 회색). 이름은 설정에서 붙인다 (hooks/usePalette.ts)
export const EVENT_COLORS = ['#D9D9D9', '#BBC9E2', '#F7A3A7', '#EEDC9A', '#CAE0B8', '#E7B5BF', '#F2C4A0', '#BCADCD', '#D2AEAE']
export const DEFAULT_EVENT_COLOR = EVENT_COLORS[1]
// 시간 블록(시간을 잡은 할 일)의 색 — 팔레트의 첫 색. 색을 고르지 않은 블록, 코딩 작업 제안과 그것을 확정한 블록이 이 색이다
export const TASK_COLOR = EVENT_COLORS[0]
// 로드맵에서 넣은 일정(목표와 주간 점검)의 색 — 다른 데 쓰던 색과 섞이지 않게 따로 둔다
export const GOAL_COLOR = EVENT_COLORS[8]
// 예전 팔레트로 저장된 색 → 지금 팔레트의 같은 자리 색
const LEGACY_COLORS: Record<string, string> = {
  '#5b8def': '#BBC9E2',
  '#e5484d': '#F7A3A7', '#eb5757': '#F7A3A7',
  '#3fae74': '#CAE0B8', '#4caf7d': '#CAE0B8',
  '#9061d6': '#BCADCD', '#9b6dd6': '#BCADCD',
  '#f2994a': '#F2C4A0', '#f0883e': '#F2C4A0',
  '#e2b33c': '#EEDC9A', '#e0b33a': '#EEDC9A',
  '#8a8a8a': '#D9D9D9', '#8b919a': '#D9D9D9',
}
// 저장된 색 → 지금 팔레트의 색 (일정에 저장된 색, 설정에서 색에 걸어 둔 것 모두 이걸로 읽는다)
export const paletteKey = (c: string): string => LEGACY_COLORS[c] ?? c
export const defaultColor = (t: Todo): string => t.kind !== 'event' ? TASK_COLOR : t.goal ? GOAL_COLOR : DEFAULT_EVENT_COLOR
// 색 (팔레트의 원래 색) — 고르지 않으면 defaultColor. 시간 없는 할 일에는 없다
export function colorKey(t: Todo): string | undefined {
  if (t.kind !== 'event' && !t.start) return undefined
  return (t.color && paletteKey(t.color)) || defaultColor(t)
}
// 화면에 그릴 색 — 팔레트 색은 설정에서 바꿀 수 있어서 CSS 변수로 그린다 (hooks/usePalette.ts 가 채운다)
export function shownColor(c: string): string {
  const i = EVENT_COLORS.indexOf(c)
  return i < 0 ? c : `var(--pal-${i})`
}
export const eventColor = (t: Todo) => shownColor(colorKey(t) ?? DEFAULT_EVENT_COLOR)
// 시간을 잡은 할 일의 색 — 시간이 없으면 없다
export const taskColor = (t: Todo) => { const c = colorKey(t); return c && shownColor(c) }
// 색으로 걸러 볼 때(focus) 흐리게 둘 것 — 그 색이 아닌 것 모두 (색이 없는, 시간 없는 할 일도)
export const offFocus = (t: Todo, focus: string | null) => !!focus && colorKey(t) !== focus
// 목록·칩에 찍는 색 표시 — 일정·시간 블록은 제 색, 시간 없는 할 일은 흐린 회색
export const markColor = (t: Todo) => t.kind === 'event' ? eventColor(t) : taskColor(t) ?? 'var(--c-muted)'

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
      loadRoadmap: () => Promise<Roadmap[]>
      saveRoadmap: (maps: Roadmap[]) => Promise<void>
      loadBoard: () => Promise<BoardItem[]>
      saveBoard: (items: BoardItem[]) => Promise<void>
      loadPhoto: (name: string) => Promise<string | null>  // data: 주소, 없는 사진이면 null
      addPhotos: (items: BoardItem[], photos: { photo: string; bytes: Uint8Array }[]) => boolean
      settings: Settings  // 켤 때의 설정 — 화면에서는 hooks/useSettings.ts 를 거쳐 쓴다
      setSettings: (patch: SettingsPatch) => Promise<void>
      onUpdateAvailable: (cb: () => void) => () => void
      onUpdateDownloaded: (cb: () => void) => () => void
      installUpdate: () => Promise<void>
      clearAllData: () => Promise<boolean>
      listBackups: () => Promise<string[]>  // 'YYYY-MM-DD', 되돌리기 직전에 만든 것은 'YYYY-MM-DD_HHMMSS' — 새것부터
      restoreBackup: (name: string) => Promise<boolean>
      openDataFolder: () => Promise<void>  // 기록이 저장된 폴더를 탐색기로
      loadClaudeUsage: () => Promise<UsageByDay>
      loadClaudeHealth: () => Promise<ClaudeHealth>
      loadGithubStatus: () => Promise<GithubStatus>
      onGithubStatus: (cb: (status: GithubStatus) => void) => () => void
      loadActivityProposals: () => Promise<ActivityProposal[]>
      acceptActivityProposal: (id: string, block: Todo) => boolean
      dismissActivityProposal: (id: string) => Promise<void>
      flushRecords: () => boolean
      onPrepareLeave: (flush: () => boolean) => void
      getLiveActivity: () => Promise<LiveActivity | null>
      onLiveActivity: (cb: (live: LiveActivity | null) => void) => () => void
      onOpenItem: (cb: (id: string) => void) => () => void                      // 시작 전 알림을 눌렀다
      onOpenProposal: (cb: (p: ActivityProposal) => void) => () => void        // 작업이 끝났다는 알림을 눌렀다
      onAcceptProposal: (cb: (p: ActivityProposal) => void) => () => void      // 그 알림의 '확정'을 눌렀다
      isSaveFailing: () => Promise<boolean>  // 기록이 디스크에 써지지 않고 있나
      onSaveFailing: (cb: (failing: boolean) => void) => () => void
      viewFolder: string | null  // 보기 전용으로 읽는 다른 PC 의 기록 폴더 (아니면 null)
      chooseViewFolder: () => Promise<void>
      clearViewFolder: () => Promise<void>
      onDataChanged: (cb: (key: 'activity' | 'records') => void) => () => void
      getAutoLaunch: () => Promise<boolean>
      setAutoLaunch: (enabled: boolean) => Promise<boolean>
    }
  }
}
