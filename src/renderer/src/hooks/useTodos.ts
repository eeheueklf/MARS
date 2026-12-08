import { useState, useEffect, useRef, useMemo } from 'react'
import { Todo, withDate, patchTodo } from '../types/todo'
import { todayStr } from '../utils/date'
import { queuePush, pullData, mergeById } from '../lib/firestoreSync'
import { auth } from '../lib/firebase'

interface AddOptions {
  date?: string
  repeat?: 'daily'
  parentId?: string
  kind?: 'task' | 'event'
}

const byStartTime = (a: Todo, b: Todo) =>
  a.start ? (b.start ? a.start.localeCompare(b.start) : 1) : (b.start ? -1 : 0)

export function useTodos() {
  const [allTodos, setAllTodos] = useState<Todo[]>([])
  // 클라우드와 합치기까지 끝났는지 — 데이터 옮기기(예전 주간 할 일)는 그 뒤에
  const [ready, setReady] = useState(false)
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
      setReady(true)
      if (pushPendingRef.current) {
        pushPendingRef.current = false
        pushTodos(data)
      }
    })()
    const off = window.api.onDataChanged((key) => {
      // 설정의 '전체 데이터 삭제' 뒤 다시 읽는다
      if (key === 'all') window.api.loadTodos().then(setAllTodos)
    })
    return () => { off?.() }
  }, [])

  const save = (next: Todo[]) => {
    setAllTodos(next)
    window.api.saveTodos(next)
    pushTodos(next)
  }

  const today = todayStr()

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

  const overdueTodos = useMemo(
    () => allTodos.filter(t =>
      t.kind !== 'event' && !t.repeat && !!t.date && t.date < today && !t.done && !t.skipped && !parentIdsWithChildren.has(t.id)
    ),
    [allTodos, today, parentIdsWithChildren]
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
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || byStartTime(a, b)),
    [allTodos, today]
  )

  return {
    allTodos,
    ready,
    todayTodos,
    upcomingEvents,
    overdueTodos,
    scheduledTodos,
    archiveTodos,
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
    // 여러 필드 수정 — undefined 로 준 필드는 지운다 (캘린더의 시간·색·종일 전환, 끌어다 놓기)
    // 할 일의 날짜가 바뀌면 하위 할 일도 같은 날로 (moveToDate 와 같은 규칙)
    patchTodo: (id: string, patch: Partial<Todo>) => {
      const target = allTodos.find(t => t.id === id)
      const moveChildren = !!patch.date && target?.kind !== 'event'
      save(allTodos.map(t => {
        if (t.id === id) return patchTodo(t, patch)
        if (moveChildren && t.parentId === id) return withDate(t, patch.date!)
        return t
      }))
    },
    // 시간까지 정한 일정 추가 — 만든 id 를 돌려준다 (캘린더가 바로 선택)
    addEvent: (fields: Omit<Todo, 'id' | 'done' | 'kind'>): string => {
      const id = crypto.randomUUID()
      save([...allTodos, { ...fields, id, done: false, kind: 'event' }])
      return id
    },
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
    skipTodo: (id: string) => {
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const ids = new Set([id, ...childIds])
      save(allTodos.map(t => ids.has(t.id) ? { ...t, skipped: true } : t))
    },
    // 여러 개 한 번에 지우기 (하위 할 일까지)
    removeTodos: (ids: string[]) => {
      const drop = new Set(ids)
      save(allTodos.filter(t => !drop.has(t.id) && !(t.parentId && drop.has(t.parentId))))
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

      const needsConvert = !dragItem.repeat && !targetItem.repeat && dragItem.date !== targetItem.date

      const convert = (t: Todo): Todo => needsConvert ? withDate(t, targetItem.date!) : t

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
