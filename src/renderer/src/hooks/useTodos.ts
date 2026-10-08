import { useState, useEffect } from 'react'
import { Todo } from '../types/todo'
import { todayStr } from '../utils/date'
import { pushData, pullData, mergeById } from '../lib/firestoreSync'
import { auth } from '../lib/firebase'

interface AddOptions {
  later?: boolean
  date?: string
  repeat?: 'daily'
  parentId?: string
  kind?: 'task' | 'event'
}

export function useTodos() {
  const [allTodos, setAllTodos] = useState<Todo[]>([])

  useEffect(() => {
    window.api.loadTodos().then(async (local) => {
      const data = await pullData('todos', local as Todo[], mergeById)
      setAllTodos(data)
      if (auth.currentUser) window.api.saveTodos(data)
    })
    const off = window.api.onDataChanged((key) => {
      if (key === 'todos' || key === 'all') window.api.loadTodos().then(setAllTodos)
    })
    return () => { off?.() }
  }, [])

  const save = (next: Todo[]) => {
    setAllTodos(next)
    window.api.saveTodos(next)
    pushData('todos', next)
  }

  const today = todayStr()
  const isTask = (t: Todo) => t.kind !== 'event'

  const todayTodos: Todo[] = [
    ...allTodos
      .filter(t => isTask(t) && t.repeat === 'daily' && !t.stopped)
      .map(t => ({ ...t, done: t.completedDates?.includes(today) ?? false })),
    ...allTodos.filter(t => isTask(t) && !t.repeat && t.date === today),
  ]
  const todayEvents: Todo[] = allTodos.filter(t => t.kind === 'event' && t.date === today)
  const parentIdsWithChildren = new Set(allTodos.map(t => t.parentId).filter((id): id is string => !!id))
  const overdueTodos = allTodos.filter(t =>
    isTask(t) && !t.repeat && !!t.date && t.date < today && !t.done && !t.skipped && !parentIdsWithChildren.has(t.id)
  )
  const laterTodos = allTodos.filter(t => isTask(t) && !t.repeat && !t.date && !t.done)
  const scheduledTodos = allTodos.filter(t => isTask(t) && !t.repeat && !!t.date && t.date > today && !t.done)
  const archiveTodos = allTodos.filter(t => isTask(t) && !t.repeat && !!t.date && t.date < today)
  const upcomingEvents: Todo[] = allTodos
    .filter(t => t.kind === 'event' && !!t.date && t.date > today)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))

  return {
    allTodos,
    todayTodos,
    todayEvents,
    upcomingEvents,
    overdueTodos,
    laterTodos,
    scheduledTodos,
    archiveTodos,
    addTodo: (text: string, options?: AddOptions) => {
      const base = {
        id: crypto.randomUUID(),
        text,
        done: false,
      }
      if (options?.kind === 'event') {
        const newEvent: Todo = {
          ...base,
          kind: 'event',
          date: options.date ?? today,
        }
        save([...allTodos, newEvent])
        return
      }
      if (options?.parentId) {
        const parent = allTodos.find(t => t.id === options.parentId)
        const newChild: Todo = {
          ...base,
          parentId: options.parentId,
          date: parent?.date,
        }
        save([...allTodos, newChild])
        return
      }
      const newTodo: Todo = options?.repeat === 'daily'
        ? { ...base, repeat: 'daily', completedDates: [] }
        : { ...base, date: options?.date ?? (options?.later ? undefined : today) }
      save([...allTodos, newTodo])
    },
    toggleTodo: (id: string) =>
      save(allTodos.map(t => {
        if (t.id !== id) return t
        if (t.repeat === 'daily') {
          const dates = t.completedDates ?? []
          const has = dates.includes(today)
          return {
            ...t,
            completedDates: has ? dates.filter(d => d !== today) : [...dates, today],
          }
        }
        return { ...t, done: !t.done }
      })),
    removeTodo: (id: string) => {
      const target = allTodos.find(t => t.id === id)
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const idsToRemove = new Set([id, ...childIds])
      if (target?.repeat === 'daily') {
        const remainingDates = (target.completedDates ?? []).filter(d => d !== today)
        if (remainingDates.length === 0) {
          save(allTodos.filter(t => !idsToRemove.has(t.id)))
          return
        }
        save(allTodos.map(t =>
          idsToRemove.has(t.id)
            ? { ...t, stopped: true, completedDates: remainingDates }
            : t
        ))
        return
      }
      save(allTodos.filter(t => !idsToRemove.has(t.id)))
    },
    updateTodo: (id: string, text: string) =>
      save(allTodos.map(t => t.id === id ? { ...t, text } : t)),
    moveToToday: (id: string) => {
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const ids = new Set([id, ...childIds])
      save(allTodos.map(t => ids.has(t.id) ? { ...t, date: today } : t))
    },
    moveToDate: (id: string, date: string) => {
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const ids = new Set([id, ...childIds])
      save(allTodos.map(t => ids.has(t.id) ? { ...t, date } : t))
    },
    moveToLater: (id: string) => {
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const ids = new Set([id, ...childIds])
      save(allTodos.map(t => ids.has(t.id) ? { ...t, date: undefined } : t))
    },
    skipTodo: (id: string) => {
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const ids = new Set([id, ...childIds])
      save(allTodos.map(t => ids.has(t.id) ? { ...t, skipped: true } : t))
    },
    getChildren: (parentId: string) => allTodos.filter(t => t.parentId === parentId),
    moveTodo: (dragId: string, targetId: string, position: 'before' | 'after') => {
      if (dragId === targetId) return
      const dragItem = allTodos.find(t => t.id === dragId)
      const targetItem = allTodos.find(t => t.id === targetId)
      if (!dragItem || !targetItem) return

      const scope = (t: Todo) =>
        t.repeat === 'daily' ? 'daily'
        : !t.date ? 'later'
        : t.date === today ? 'today'
        : 'other'

      if (dragItem.parentId) {
        if (targetItem.parentId !== dragItem.parentId) return
        const filtered = allTodos.filter(t => t.id !== dragId)
        const targetIdx = filtered.findIndex(t => t.id === targetId)
        if (targetIdx < 0) return
        const insertIdx = position === 'before' ? targetIdx : targetIdx + 1
        save([
          ...filtered.slice(0, insertIdx),
          dragItem,
          ...filtered.slice(insertIdx),
        ])
        return
      }

      if (targetItem.parentId) return
      if (scope(dragItem) !== scope(targetItem)) return

      const dragChildren = allTodos.filter(t => t.parentId === dragId)
      const blockIds = new Set<string>([dragId, ...dragChildren.map(c => c.id)])
      const dragBlock = allTodos.filter(t => blockIds.has(t.id))
      const remaining = allTodos.filter(t => !blockIds.has(t.id))

      const targetIdx = remaining.findIndex(t => t.id === targetId)
      if (targetIdx < 0) return

      let insertIdx: number
      if (position === 'before') {
        insertIdx = targetIdx
      } else {
        let lastIdx = targetIdx
        for (let i = targetIdx + 1; i < remaining.length; i++) {
          if (remaining[i].parentId === targetId) lastIdx = i
          else break
        }
        insertIdx = lastIdx + 1
      }

      save([
        ...remaining.slice(0, insertIdx),
        ...dragBlock,
        ...remaining.slice(insertIdx),
      ])
    },
  }
}
