import { useMemo } from 'react'
import { useRecords } from './useRecords'
import { Todo, withDate, patchTodo } from '../types/todo'
import { todayStr } from '../utils/date'

interface AddOptions {
  repeat?: 'daily'
  parentId?: string
}

export function useTodos() {
  const [allTodos, save] = useRecords<Todo>(window.api.loadTodos, window.api.saveTodos)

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

  // 시간을 잡은 할 일은 일정으로 본다 — 캘린더 시간표에서만 보이고 할 일 목록(오늘·지난·예정)에는 안 띄운다
  const todayTodos = useMemo<Todo[]>(() => [
    ...allTodos
      .filter(t => t.kind !== 'event' && t.repeat === 'daily')
      .map(t => ({ ...t, done: t.completedDates?.includes(today) ?? false })),
    ...allTodos.filter(t => t.kind !== 'event' && !t.repeat && !t.start && t.date === today),
  ], [allTodos, today])

  const overdueTodos = useMemo(
    () => allTodos.filter(t =>
      t.kind !== 'event' && !t.repeat && !t.start && !!t.date && t.date < today && !t.done && !t.skipped && !parentIdsWithChildren.has(t.id)
    ),
    [allTodos, today, parentIdsWithChildren]
  )

  const scheduledTodos = useMemo(
    () => allTodos.filter(t => t.kind !== 'event' && !t.repeat && !t.start && !!t.date && t.date > today && !t.done),
    [allTodos, today]
  )
  // 다가오는 종일 일정 — 시간 잡힌 일정은 캘린더 시간표에서만 보이고 할 일 목록에는 안 띄운다
  const upcomingEvents = useMemo<Todo[]>(() =>
    allTodos
      .filter(t => t.kind === 'event' && !t.start && !!t.date && t.date > today)
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '')),
    [allTodos, today]
  )

  return {
    allTodos,
    todayTodos,
    upcomingEvents,
    overdueTodos,
    scheduledTodos,
    addTodo: (text: string, options?: AddOptions) => {
      const base = {
        id: crypto.randomUUID(),
        text,
        done: false,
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
        : { ...base, date: today }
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
      const childIds = allTodos.filter(t => t.parentId === id).map(t => t.id)
      const idsToRemove = new Set([id, ...childIds])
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
    // 이미 한 일을 시간 블록으로 (Claude Code 제안 확정) — 완료된 할 일. 만든 id 를 돌려준다
    addDoneBlock: (fields: { text: string; date: string; start: string; end: string }): string => {
      const id = crypto.randomUUID()
      save([...allTodos, { ...fields, id, done: true }])
      return id
    },
    // 플래너에서 옮겨 온 블록들 — 이미 있는 것(같은 id)은 건너뛰고, 새로 넣은 개수를 돌려준다
    addBlocks: (blocks: Todo[]): number => {
      const have = new Set(allTodos.map(t => t.id))
      const fresh = blocks.filter(b => !have.has(b.id))
      if (fresh.length) save([...allTodos, ...fresh])
      return fresh.length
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
