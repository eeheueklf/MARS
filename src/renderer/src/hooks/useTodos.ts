import { useMemo } from 'react'
import { useRecords } from './useRecords'
import type { Todo, TodoRepeat } from '../types/todo'
import { type Every, type Scope, editOccurrence, expandRepeats, findItem, parseOccurrence, removeOccurrence, setRepeat, setUntil } from '../../../shared/repeat'
import { addDays, todayStr } from '../utils/date'
import { type Removed, putBack, revert } from '../utils/restore'
import type { Deleted } from './useUndo'
import * as ops from './todoOps'

// 할 일·일정 목록 — 불러오고 저장하는 것만 여기서 하고, 고르고 바꾸는 규칙은 todoOps.ts 에 있다.
// 바꾸는 것은 모두 가장 최근 목록(all)에서 만든다 — 다시 그려지기 전에 잇달아 불려도 앞의 변경이 남는다
export function useTodos() {
  const [allTodos, save] = useRecords<Todo>(window.api.loadTodos, window.api.saveTodos)
  const today = todayStr()

  const childrenByParent = useMemo(() => ops.childrenByParent(allTodos), [allTodos])
  const todayTodos = useMemo(() => ops.todayTodos(allTodos, today), [allTodos, today])
  const overdueTodos = useMemo(() => ops.overdueTodos(allTodos, today, addDays(today, -ops.OVERDUE_DAYS)), [allTodos, today])
  const scheduledTodos = useMemo(() => ops.scheduledTodos(allTodos, today), [allTodos, today])
  const upcomingEvents = useMemo(() => ops.upcomingEvents(expandRepeats(allTodos, addDays(today, 1), addDays(today, 366)), today), [allTodos, today])

  // 고치고, 그 뒤에 이것을 가리키는 id 를 돌려준다 — 반복 일정의 회차면 scope 만큼 고치는데, 떼어 내면 id 가 바뀐다
  const patchTodo = (id: string, patch: Partial<Todo>, scope: Scope = 'one'): string => {
    let next = id
    save(all => {
      const at = parseOccurrence(id)
      if (!at) return ops.patchTodoIn(all, id, patch)
      if (all.some(t => t.id === at.id && t.repeat)) return ops.patchRepeatDay(all, at.id, at.date, patch)
      const r = editOccurrence(all, id, patch, scope, crypto.randomUUID())
      next = r.id
      return r.all
    })
    return next
  }

  // run 이 바꾼 것을 무르는 함수를 돌려준다 (바뀐 것이 없으면 null)
  const track = (run: () => void): (() => void) | null => {
    let before: Todo[] = [], after = before
    save(all => { before = after = all; return all })
    run()
    save(all => { after = all; return all })
    const undo = revert(before, after)
    return undo && (() => save(undo))
  }

  return {
    allTodos,
    track,
    todayTodos,
    upcomingEvents,
    scheduledTodos,
    overdueTodos,
    getChildren: (parentId: string) => childrenByParent.get(parentId) ?? [],
    addTodo: (text: string, options?: ops.AddOptions) => {
      const id = crypto.randomUUID()
      save(all => ops.addTodo(all, id, text, today, options))
    },
    toggleTodo: (id: string) => save(all => ops.toggleTodo(all, id, today)),
    // 지우고, 되돌릴 방법을 돌려준다 (지운 것이 없으면 null). 반복 일정의 회차면 scope 만큼 지운다
    removeTodo: (id: string, scope: Scope = 'one'): Deleted | null => {
      const at = parseOccurrence(id)
      if (at) {
        let gone: Todo | undefined
        let series: Removed<Todo>[] = []
        save(all => {
          gone = findItem(all, id)
          if (!gone) return all
          series = ops.removedWith(all, at.id)
          return removeOccurrence(all, id, scope)
        })
        if (!gone) return null
        const { until, skip = [] } = series[0].item
        // 남아 있는 일정이면 지운 회차만 다시 살린다 — 그 사이 고친 것은 그대로 둔다
        const revive = (t: Todo): Todo => scope === 'one'
          ? { ...t, skip: t.skip?.filter(d => d !== at.date) }
          : { ...t, until, skip: [...new Set([...(t.skip ?? []), ...skip])] }
        return {
          id, name: gone.text,
          restore: () => save(all => all.some(t => t.id === at.id) ? all.map(t => t.id === at.id ? revive(t) : t) : putBack(all, series)),
        }
      }
      let removed: Removed<Todo>[] = []
      save(all => {
        removed = ops.removedWith(all, id)
        return removed.some(r => r.item.id === id && r.item.repeat) ? ops.endRepeat(all, id) : ops.removeTodo(all, id)
      })
      const target = removed.find(r => r.item.id === id)?.item
      if (!target) return null
      // 한 날이 남아 있는 반복 할 일이면 반복만 다시 켠다
      const revive = (t: Todo): Todo => t.id === id && target.repeat ? { ...t, repeat: target.repeat } : t
      return { id, name: target.text, restore: () => save(all => putBack(all.map(revive), removed)) }
    },
    updateTodo: (id: string, text: string) => { patchTodo(id, { text }) },
    patchTodo,
    setRule: (id: string, repeat: TodoRepeat) => { patchTodo(id, { repeat }) },
    // 반복을 켜고, 주기를 바꾸고, 끈다 — 이 회차부터 뒤로. 그 뒤에 이 일정을 가리키는 id 를 돌려준다
    setEvery: (id: string, every: Every | undefined, days?: number[]): string => {
      let next = id
      save(all => {
        const r = setRepeat(all, id, every, crypto.randomUUID(), days)
        next = r.id
        return r.all
      })
      return next
    },
    setUntil: (id: string, until: string | undefined) => save(all => setUntil(all, id, until)),
    // 복제해서 다른 자리에 — 만든 id 를 돌려준다 (없는 것이면 null)
    copyTodo: (id: string, patch: Partial<Todo>): string | null => {
      let next: string | null = null
      save(all => {
        const made = ops.copyTodo(all, findItem(all, id), patch, () => crypto.randomUUID())
        next = made[0]?.id ?? null
        return made.length ? [...all, ...made] : all
      })
      return next
    },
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
