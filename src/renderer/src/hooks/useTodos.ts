import { useState, useEffect } from 'react'
import { Todo } from '../types/todo'
import { todayStr } from '../utils/date'

interface AddOptions {
  later?: boolean
  repeat?: 'daily'
}

export function useTodos() {
  const [allTodos, setAllTodos] = useState<Todo[]>([])

  useEffect(() => {
    window.api.loadTodos().then(setAllTodos)
  }, [])

  const save = (next: Todo[]) => {
    setAllTodos(next)
    window.api.saveTodos(next)
  }

  const today = todayStr()

  const todayTodos: Todo[] = [
    ...allTodos.filter(t => !t.repeat && t.date === today),
    ...allTodos
      .filter(t => t.repeat === 'daily' && !t.stopped)
      .map(t => ({ ...t, done: t.completedDates?.includes(today) ?? false })),
  ]
  const overdueTodos = allTodos.filter(t => !t.repeat && !!t.date && t.date < today && !t.done)
  const laterTodos = allTodos.filter(t => !t.repeat && !t.date && !t.done)
  const archiveTodos = allTodos.filter(t => !t.repeat && !!t.date && t.date < today)

  return {
    allTodos,
    todayTodos,
    overdueTodos,
    laterTodos,
    archiveTodos,
    addTodo: (text: string, options?: AddOptions) => {
      const base = {
        id: crypto.randomUUID(),
        text,
        done: false,
      }
      const newTodo: Todo = options?.repeat === 'daily'
        ? { ...base, repeat: 'daily', completedDates: [] }
        : { ...base, date: options?.later ? undefined : today }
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
      const shouldKeep = target?.repeat === 'daily' && (target.completedDates?.length ?? 0) > 0
      if (shouldKeep) {
        save(allTodos.map(t => t.id === id ? { ...t, stopped: true } : t))
      } else {
        save(allTodos.filter(t => t.id !== id))
      }
    },
    updateTodo: (id: string, text: string) =>
      save(allTodos.map(t => t.id === id ? { ...t, text } : t)),
    moveToToday: (id: string) =>
      save(allTodos.map(t => t.id === id ? { ...t, date: today } : t)),
    moveToLater: (id: string) =>
      save(allTodos.map(t => t.id === id ? { ...t, date: undefined } : t)),
  }
}
