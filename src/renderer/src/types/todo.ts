import { Note } from './note'
import { Journal } from './journal'
import { Period } from './settings'
import { WikiNode } from './wiki'

export interface Todo {
  id: string
  text: string
  done: boolean
  date?: string
  period?: Period
  repeat?: 'daily'
  completedDates?: string[]
  stopped?: boolean
  skipped?: boolean
  parentId?: string
  kind?: 'task' | 'event'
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
    }
  }
}
