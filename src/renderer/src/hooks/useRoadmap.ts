import { trackChange, useRecords } from './useRecords'
import type { Deleted } from './useUndo'
import type { BoardItem, Goal, PieceKind } from '../types/goal'
import { todayStr } from '../utils/date'
import { linkProject, setCurrent } from '../calendar/roadmap'
import { newPiece, placed } from '../calendar/board'

// 로드맵 — 목표, 그리고 판에 놓은 것. 규칙은 calendar/roadmap.ts 와 board.ts 에 있다.
// 고친 것은 모두 되돌릴 수 있게 onChanged 로 알린다
export function useRoadmap(onChanged: (change: Deleted) => void) {
  const [goals, save] = useRecords<Goal>(window.api.loadRoadmap, window.api.saveRoadmap)
  const [board, saveBoard] = useRecords<BoardItem>(window.api.loadBoard, window.api.saveBoard)
  const track = trackChange(save)
  const trackBoard = trackChange(saveBoard)
  // 목표와 판을 함께 바꾸면 되돌리기도 한 번에 된다
  const change = (name: string, what: Deleted['what'], next: { goals?: (all: Goal[]) => Goal[]; board?: (all: BoardItem[]) => BoardItem[] }) => {
    const undo = [
      next.goals && track(() => save(next.goals!)),
      next.board && trackBoard(() => saveBoard(all => next.board!(placed(goals, all)))),
    ].filter(fn => !!fn)
    if (undo.length) onChanged({ name, what, restore: () => undo.forEach(fn => fn()) })
  }
  const edit = (id: string, next: (g: Goal) => Goal) =>
    change(goals.find(g => g.id === id)?.text ?? '', 'changed', { goals: all => all.map(g => g.id === id ? next(g) : g) })

  return {
    goals,
    // from 높이부터 빈자리에 놓는다. 새 목표의 id 를 돌려준다
    add: (text: string, from: number): string => {
      const id = crypto.randomUUID()
      change(text, 'changed', { goals: all => [...all, { id, text }], board: all => [...all, newPiece(all, crypto.randomUUID(), 'goal', id, from)] })
      return id
    },
    update: (id: string, patch: Partial<Goal>) => edit(id, g => ({ ...g, ...patch })),
    setCurrent: (id: string, value: number | null) => edit(id, g => setCurrent(g, value, todayStr())),
    // 달력의 막대에서 부른다 — 스위치를 다시 누르면 되니 알리지 않는다
    linkProject: (project: string, id: string | undefined) => save(all => linkProject(all, project, id)),
    // 목표를 지우면 그 목표의 일정과 그래프 조각도 뗀다
    remove: (g: Goal) => change(g.text, undefined, { goals: all => all.filter(x => x.id !== g.id), board: all => all.filter(t => t.goal !== g.id) }),
    board: placed(goals, board),
    addToBoard: (name: string, items: BoardItem[]) => change(name, 'changed', { board: all => [...all, ...items] }),
    addPiece: (name: string, kind: PieceKind, goal: string, from: number) =>
      change(name, 'changed', { board: all => [...all, newPiece(all, crypto.randomUUID(), kind, goal, from)] }),
    updateOnBoard: (name: string, id: string, patch: Partial<BoardItem>) => change(name, 'changed', { board: all => all.map(t => t.id === id ? { ...t, ...patch } : t) }),
    removeFromBoard: (name: string, id: string) => change(name, undefined, { board: all => all.filter(t => t.id !== id) }),
  }
}
export type Roadmap = ReturnType<typeof useRoadmap>
