import { Note } from './note'
import { Journal } from './journal'
import { Period } from './settings'
import { WikiNode } from './wiki'

export interface Todo {
  id: string
  text: string
  done: boolean
  date?: string
  week?: string  // 주간 할 일: 그 주 일요일 'YYYY-MM-DD' (date 와 함께 쓰지 않음)
  period?: Period
  repeat?: 'daily'
  completedDates?: string[]
  stopped?: boolean
  skipped?: boolean
  parentId?: string
  kind?: 'task' | 'event'
}

// date / week 전환 — 값을 undefined 로 두지 않고 키를 지운다 (Firestore 는 undefined 필드를 거부)
export function withDate(t: Todo, date: string): Todo {
  const { week: _week, ...rest } = t
  return { ...rest, date }
}

export function withWeek(t: Todo, week: string): Todo {
  const { date: _date, ...rest } = t
  return { ...rest, week }
}

export interface InboxItem {
  id: string
  text: string
  createdAt: string
}

export type Tab =
  | 'today' | 'memo' | 'todo' | 'journal' | 'history' | 'settings'
  | 'dashboard' | 'notes' | 'next' | 'archive' | 'schedule' | 'inbox' | 'planner' | 'wiki'

export type Mode = 'badge' | 'full'

declare global {
  interface Window {
    api: {
      loadTodos: () => Promise<Todo[]>
      saveTodos: (todos: Todo[]) => Promise<void>
      setWindowMode: (mode: Mode) => Promise<void>
      closeWindow: () => Promise<void>
      loadNotes: () => Promise<Note[]>
      saveNotes: (notes: Note[]) => Promise<void>
      loadJournals: () => Promise<Journal[]>
      saveJournals: (journals: Journal[]) => Promise<void>
      loadSettings: () => Promise<unknown>
      saveSettings: (settings: unknown) => Promise<void>
      loadInbox: () => Promise<InboxItem[]>
      saveInbox: (items: InboxItem[]) => Promise<void>
      loadPlanner: () => Promise<unknown>
      savePlanner: (data: unknown) => Promise<void>
      loadWiki: () => Promise<WikiNode[]>
      saveWiki: (nodes: WikiNode[]) => Promise<void>
      onUpdateAvailable: (cb: () => void) => void
      onUpdateDownloaded: (cb: () => void) => void
      installUpdate: () => Promise<void>
      clearAllData: () => Promise<boolean>
      deskcalIsOpen: () => Promise<boolean>
      deskcalOpen: () => Promise<boolean>
      deskcalClose: () => Promise<boolean>
      deskcalToggle: () => Promise<boolean>
      onDataChanged: (cb: (key: 'todos' | 'notes' | 'settings' | 'inbox' | 'journals' | 'planner' | 'wiki' | 'all') => void) => () => void
      getAutoLaunch: () => Promise<boolean>
      setAutoLaunch: (enabled: boolean) => Promise<boolean>
    }
  }
}
