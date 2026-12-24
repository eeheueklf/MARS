import { useMemo } from 'react'
import { useRecords } from './useRecords'
import type { Todo } from '../types/todo'
import { todayStr } from '../utils/date'
import { type Removed, putBack } from '../utils/restore'
import type { Deleted } from './useUndo'
import * as ops from './todoOps'

// 할 일·일정 목록 — 불러오고 저장하는 것만 여기서 하고, 고르고 바꾸는 규칙은 todoOps.ts 에 있다.
// 바꾸는 것은 모두 가장 최근 목록(all)에서 만든다 — 다시 그려지기 전에 잇달아 불려도 앞의 변경이 남는다
export function useTodos() {
  const [allTodos, save] = useRecords<Todo>(window.api.loadTodos, window.api.saveTodos)
  const today = todayStr()

  const childrenByParent = useMemo(() => ops.childrenByParent(allTodos), [allTodos])
  const todayTodos = useMemo(() => ops.todayTodos(allTodos, today), [allTodos, today])
  const scheduledTodos = useMemo(() => ops.scheduledTodos(allTodos, today), [allTodos, today])
  const upcomingEvents = useMemo(() => ops.upcomingEvents(allTodos, today), [allTodos, today])

  return {
    allTodos,
    todayTodos,
    upcomingEvents,
    scheduledTodos,
    getChildren: (parentId: string) => childrenByParent.get(parentId) ?? [],
    addTodo: (text: string, options?: ops.AddOptions) => {
      const id = crypto.randomUUID()
      save(all => ops.addTodo(all, id, text, today, options))
    },
    toggleTodo: (id: string) => save(all => ops.toggleTodo(all, id, today)),
    // 지우고, 되돌릴 방법을 돌려준다 (지운 것이 없으면 null)
    removeTodo: (id: string): Deleted | null => {
      let removed: Removed<Todo>[] = []
      save(all => {
        removed = ops.removedWith(all, id)
        return ops.removeTodo(all, id)
      })
      const target = removed.find(r => r.item.id === id)
      return target ? { id, name: target.item.text, restore: () => save(all => putBack(all, removed)) } : null
    },
    updateTodo: (id: string, text: string) => save(all => ops.patchTodoIn(all, id, { text })),
    patchTodo: (id: string, patch: Partial<Todo>) => save(all => ops.patchTodoIn(all, id, patch)),
    // 시간까지 정한 일정 추가 — 만든 id 를 돌려준다 (캘린더가 바로 선택)
    addEvent: (fields: Omit<Todo, 'id' | 'done' | 'kind'>): string => {
      const id = crypto.randomUUID()
      save(all => [...all, { ...fields, id, done: false, kind: 'event' }])
      return id
    },
    // 이미 한 일을 시간 블록으로 (Claude Code 제안 확정) — 완료된 할 일. 만든 id 를 돌려준다
    addDoneBlock: (fields: Required<Pick<Todo, 'text' | 'date' | 'start' | 'end' | 'work'>>): string => {
      const id = crypto.randomUUID()
      save(all => [...all, { ...fields, id, done: true }])
      return id
    },
    moveToDate: (id: string, date: string) => save(all => ops.moveToDate(all, id, date)),
    moveTodo: (dragId: string, targetId: string, position: 'before' | 'after') =>
      save(all => ops.moveTodo(all, dragId, targetId, position)),
  }
}
