import { useMemo } from 'react'
import { L } from '../i18n'
import { trackChange, useRecords } from './useRecords'
import type { Deleted } from './useUndo'
import type { BoardItem, Goal, Roadmap } from '../types/goal'
import { firstStart, withStart } from '../calendar/roadmap'
import { revert } from '../utils/restore'
import type { PhotoData } from '../calendar/photoWork'
import { isNote, patchItem } from '../calendar/board'

// 로드맵 — 해마다 하나인 목표들과, 판에 놓은 것. 규칙은 calendar/roadmap.ts 와 board.ts 에 있다.
// 지우거나 옮긴 것은 되돌릴 수 있게 onChanged 로 알린다
export function useRoadmap(onChanged: (change: Deleted) => void) {
  const [saved, save] = useRecords<Roadmap>(window.api.loadRoadmap, window.api.saveRoadmap)
  const [items, saveItems] = useRecords<BoardItem>(window.api.loadBoard, window.api.saveBoard)
  const track = trackChange(save)
  const trackItems = trackChange(saveItems)

  const maps = useMemo(() => saved.map(withStart), [saved])
  const empty = (year: number): Roadmap => ({ id: String(year), start: firstStart(year), goals: [] })
  // 그해 로드맵이 아직 없으면 이때 만든다
  const update = (year: number, next: (map: Roadmap) => Roadmap) => save(all =>
    all.some(m => m.id === String(year)) ? all.map(m => m.id === String(year) ? next(withStart(m)) : m) : [...all, next(empty(year))])
  const updateItems = (name: string, next: (all: BoardItem[]) => BoardItem[], what?: Deleted['what'], restoreEvents?: (() => void) | null) => {
    const restore = trackItems(() => saveItems(next))
    if (restore) onChanged({ name, what, restore: () => { restore(); restoreEvents?.() } })
  }

  const saveGoal = (year: number, goal: Goal) => update(year, m => ({
    ...m, goals: m.goals.some(g => g.id === goal.id) ? m.goals.map(g => g.id === goal.id ? goal : g) : [...m.goals, goal],
  }))

  // 같은 해의 다른 목표·주간 점검은 건드리지 않는다.
  const editGoal = (year: number, goal: Goal, remove: boolean, restoreEvents?: (() => void) | null) => {
    let undo: ReturnType<typeof revert<Goal>> = null
    update(year, m => {
      const goals = remove ? m.goals.filter(g => g.id !== goal.id) : m.goals.map(g => g.id === goal.id ? goal : g)
      undo = revert(m.goals, goals)
      return { ...m, goals }
    })
    if (undo || restoreEvents) onChanged({
      name: goal.name, what: remove ? undefined : 'changed',
      restore: () => {
        if (undo) update(year, m => ({ ...m, goals: undo!(m.goals) }))
        restoreEvents?.()
      },
    })
  }

  return {
    maps,
    items,
    mapOf: (year: number): Roadmap => maps.find(m => m.id === String(year)) ?? empty(year),
    has: (year: number): boolean => maps.some(m => m.id === String(year)),
    // 글을 쓰는 대로 저장하는 것들 — 되돌리기로 알리지 않는다
    update,
    saveGoal,
    // 쪽지에서 고친 목표 — 바깥을 누르기만 해도 저장되니 되돌릴 수 있게 한다
    // restoreEvents 는 함께 바꾼 달력의 일정을 되돌린다
    changeGoal: (year: number, goal: Goal, restoreEvents: (() => void) | null) => editGoal(year, goal, false, restoreEvents),
    removeGoal: (year: number, goal: Goal) => editGoal(year, goal, true),
    // 시작일을 바꾼다 — 적은 숫자와 글은 그대로 두고 주차만 다시 센다
    changeStart: (year: number, next: Pick<Roadmap, 'start' | 'picked'>, restoreEvents: () => void) => {
      let old: Pick<Roadmap, 'start' | 'picked'> = next
      update(year, m => {
        old = { start: m.start, picked: m.picked }
        return { ...m, ...next }
      })
      onChanged({ name: `${year} ${L.roadmap.title}`, what: 'changed', restore: () => { update(year, m => ({ ...m, ...old })); restoreEvents() } })
    },
    // 한 해를 처음 상태로 — 목표와 판을 한 번에 되돌린다
    clearYear: (year: number) => {
      const restoreMap = track(() => save(all => all.filter(m => m.id !== String(year))))
      const restoreItems = trackItems(() => saveItems(all => all.filter(t => t.year !== String(year))))
      if (restoreMap || restoreItems) onChanged({ name: `${year} ${L.roadmap.title}`, restore: () => { restoreMap?.(); restoreItems?.() } })
    },
    addItems: (name: string, made: BoardItem[], restoreEvents?: (() => void) | null) => updateItems(name, all => [...all, ...made], 'added', restoreEvents),
    addPhotos: (name: string, made: BoardItem[], photos: PhotoData[]) => {
      const restore = trackItems(() => saveItems(all => [...all, ...made], () => window.api.addPhotos(made, photos)))
      if (restore) onChanged({ name, what: 'added', restore })
      return !!restore
    },
    patchItem: (name: string, item: BoardItem, patch: Partial<BoardItem>) => updateItems(name, all => patchItem(all, item, patch), 'changed'),
    removeItem: (name: string, item: BoardItem) => updateItems(name, all => isNote(item) ? patchItem(all, item, { text: '' }) : all.filter(t => t.id !== item.id)),
  }
}
export type RoadmapState = ReturnType<typeof useRoadmap>
