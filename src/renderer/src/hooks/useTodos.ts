import { useState, useEffect, useRef, useMemo } from 'react'
import { Todo, withDate, withWeek } from '../types/todo'
import { todayStr, thisWeekStr } from '../utils/date'
import { queuePush, pullData, mergeById } from '../lib/firestoreSync'
import { auth } from '../lib/firebase'

interface AddOptions {
  date?: string
  repeat?: 'daily'
  parentId?: string
  week?: string
  kind?: 'task' | 'event'
}

export function useTodos() {
  const [allTodos, setAllTodos] = useState<Todo[]>([])
  // 시작 시 클라우드 병합이 끝나기 전에 push 하면 클라우드에만 있던 항목을 덮어쓰므로 미뤄 둔다
  const pulledRef = useRef(false)
  const pushPendingRef = useRef(false)

  const pushTodos = (data: Todo[]) => {
    if (!pulledRef.current) {
      pushPendingRef.current = true
      return
    }
    queuePush('todos', data)
  }

  useEffect(() => {
    (async () => {
      let cloud: Todo[] = []
      await pullData('todos', [] as Todo[], (c) => { cloud = c ?? []; return c })
      // 받아오는 동안 다른 창이 저장했을 수 있으니 최신 로컬 기준으로 합친다
      const latest = (await window.api.loadTodos()) as Todo[]
      const data = mergeById(cloud, latest)
      setAllTodos(data)
      if (auth.currentUser) window.api.saveTodos(data)
      pulledRef.current = true
      if (pushPendingRef.current) {
        pushPendingRef.current = false
        pushTodos(data)
      }
    })()
    const off = window.api.onDataChanged((key) => {
      if (key === 'all') window.api.loadTodos().then(setAllTodos)
      // 다른 창(바탕화면 달력)은 로컬에만 저장하므로 클라우드 반영은 메인 창이 대신한다
      if (key === 'todos') {
        window.api.loadTodos().then((data) => {
          setAllTodos(data)
          pushTodos(data)
        })
      }
    })
    return () => { off?.() }
  }, [])

  const save = (next: Todo[]) => {
    setAllTodos(next)
    window.api.saveTodos(next)
    pushTodos(next)
  }

  const today = todayStr()
  const thisWeek = thisWeekStr()

  // 부모→자식 Map 하나로 getChildren을 O(1)로. 매 렌더에서 allTodos.filter 돌지 않도록.
  const childrenByParent = useMemo(() => {
    const map = new Map<string, Todo[]>()
    for (const t of allTodos) {
      if (!t.parentId) continue
      const arr = map.get(t.parentId)
      if (arr) arr.push(t)
      else map.set(t.parentId, [t])
    }
    return map
  }, [allTodos])

  const parentIdsWithChildren = useMemo(
    () => new Set(allTodos.map(t => t.parentId).filter((id): id is string => !!id)),
    [allTodos]
  )

  const todayTodos = useMemo<Todo[]>(() => [
    ...allTodos
      .filter(t => t.kind !== 'event' && t.repeat === 'daily' && !t.stopped)
      .map(t => ({ ...t, done: t.completedDates?.includes(today) ?? false })),
    ...allTodos.filter(t => t.kind !== 'event' && !t.repeat && t.date === today),
  ], [allTodos, today])

  const todayEvents = useMemo<Todo[]>(
    () => allTodos.filter(t => t.kind === 'event' && t.date === today),
    [allTodos, today]
  )

  const overdueTodos = useMemo(
    () => allTodos.filter(t =>
      t.kind !== 'event' && !t.repeat && !!t.date && t.date < today && !t.done && !t.skipped && !parentIdsWithChildren.has(t.id)
    ),
    [allTodos, today, parentIdsWithChildren]
  )

  // 완료한 주간 할 일은 그날 할 일로 옮겨지므로 주간 목록엔 미완료만 남는다
  const weekTodos = useMemo(
    () => allTodos.filter(t => t.kind !== 'event' && !!t.week && t.week === thisWeek && !t.done),
    [allTodos, thisWeek]
  )
  const pastWeekTodos = useMemo(() =>
    allTodos
      .filter(t => t.kind !== 'event' && !!t.week && t.week! < thisWeek && !t.done)
      .sort((a, b) => a.week!.localeCompare(b.week!)),
    [allTodos, thisWeek]
  )
  const upcomingWeekTodos = useMemo(() =>
    allTodos
      .filter(t => t.kind !== 'event' && !!t.week && t.week! > thisWeek && !t.done)
      .sort((a, b) => a.week!.localeCompare(b.week!)),
    [allTodos, thisWeek]
  )
  const scheduledTodos = useMemo(
    () => allTodos.filter(t => t.kind !== 'event' && !t.repeat && !!t.date && t.date > today && !t.done),
    [allTodos, today]
  )
  const archiveTodos = useMemo(
    () => allTodos.filter(t => t.kind !== 'event' && !t.repeat && !!t.date && t.date < today),
    [allTodos, today]
  )
  const upcomingEvents = useMemo<Todo[]>(() =>
    allTodos
      .filter(t => t.kind === 'event' && !!t.date && t.date > today)
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')),
    [allTodos, today]
  )

  return {
    allTodos,
    todayTodos,
    todayEvents,
    upcomingEvents,
    overdueTodos,
    scheduledTodos,
    archiveTodos,
    weekTodos,
    pastWeekTodos,
    upcomingWeekTodos,
    addTodo: (text: string, options?: AddOptions) => {
      const base = {
        id: crypto.randomUUID(),
        text,
        done: false,
      }
      if (options?.kind === 'event') {
        save([...allTodos, { ...base, kind: 'event', date: options.date ?? today }])
        return
      }
      if (options?.week) {
        save([...allTodos, { ...base, week: options.week }])
        return
      }
      if (options?.parentId) {
        const parent = allTodos.find(t => t.id === options.parentId)
        const newChild: Todo = {
          ...base,
          parentId: options.parentId,
          ...(parent?.date ? { date: parent.date } : {}),
        }
        save([...allTodos, newChild])
        return
      }
      const newTodo: Todo = options?.repeat === 'daily'
        ? { ...base, repeat: 'daily', completedDates: [] }
        : { ...base, date: options?.date ?? today }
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
        // 주간 할 일을 끝내면 그날 한 일로 옮긴다 (주간 목록에서는 빠짐)
        if (t.week && !t.done) return { ...withDate(t, today), done: true }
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
      save(allTodos.map(t => ids.has(t.id) ? withDate(t, today) : t))
    },
    moveToDate: (id: string, date: string) => {
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const ids = new Set([id, ...childIds])
      save(allTodos.map(t => ids.has(t.id) ? withDate(t, date) : t))
    },
    moveToWeek: (id: string, week: string) =>
      save(allTodos.map(t => t.id === id ? withWeek(t, week) : t)),
    skipTodo: (id: string) => {
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const ids = new Set([id, ...childIds])
      save(allTodos.map(t => ids.has(t.id) ? { ...t, skipped: true } : t))
    },
    getChildren: (parentId: string) => childrenByParent.get(parentId) ?? [],
    moveTodo: (dragId: string, targetId: string, position: 'before' | 'after') => {
      if (dragId === targetId) return
      const dragItem = allTodos.find(t => t.id === dragId)
      const targetItem = allTodos.find(t => t.id === targetId)
      if (!dragItem || !targetItem) return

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
      // 매일 반복 할 일은 날짜 개념이 달라 다른 스코프와 섞지 않는다
      if ((dragItem.repeat === 'daily') !== (targetItem.repeat === 'daily')) return

      const needsConvert =
        !dragItem.repeat && !targetItem.repeat && (
          targetItem.week
            ? dragItem.week !== targetItem.week
            : dragItem.date !== targetItem.date
        )

      const convert = (t: Todo): Todo => {
        if (!needsConvert) return t
        return targetItem.week ? withWeek(t, targetItem.week) : withDate(t, targetItem.date!)
      }

      const dragChildren = allTodos.filter(t => t.parentId === dragId)
      const blockIds = new Set<string>([dragId, ...dragChildren.map(c => c.id)])
      const dragBlock = allTodos.filter(t => blockIds.has(t.id)).map(convert)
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
