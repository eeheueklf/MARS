import { trackChange, useRecords } from './useRecords'
import type { Deleted } from './useUndo'
import type { BoardItem, Goal, Tier } from '../types/goal'
import { todayStr } from '../utils/date'
import { addGoal, linkProject, setCurrent, setDirection } from '../calendar/roadmap'

// 로드맵 — 방향 문장과 목표, 그리고 그 아래 판에 놓은 사진과 글. 규칙은 calendar/roadmap.ts 와 board.ts 에 있다.
// 고친 것은 모두 되돌릴 수 있게 onChanged 로 알린다
export function useRoadmap(onChanged: (change: Deleted) => void) {
  const [goals, save] = useRecords<Goal>(window.api.loadRoadmap, window.api.saveRoadmap)
  const [board, saveBoard] = useRecords<BoardItem>(window.api.loadBoard, window.api.saveBoard)
  const track = trackChange(save)
  const trackBoard = trackChange(saveBoard)
  const change = (name: string, next: (all: Goal[]) => Goal[], what?: Deleted['what']) => {
    const restore = track(() => save(next))
    if (restore) onChanged({ name, restore, what })
  }
  const edit = (id: string, next: (g: Goal) => Goal) =>
    change(goals.find(g => g.id === id)?.text ?? '', all => all.map(g => g.id === id ? next(g) : g), 'changed')
  const changeBoard = (name: string, next: (all: BoardItem[]) => BoardItem[], what?: Deleted['what']) => {
    const restore = trackBoard(() => saveBoard(next))
    if (restore) onChanged({ name, restore, what })
  }

  return {
    goals,
    add: (tier: Tier, text: string, row?: number) => {
      const id = crypto.randomUUID()
      change(text.trim(), all => addGoal(all, id, tier, text, row), 'changed')
    },
    setDirection: (text: string) => {
      const id = crypto.randomUUID()
      change(text.trim(), all => setDirection(all, id, text), 'changed')
    },
    update: (id: string, patch: Partial<Goal>) => edit(id, g => ({ ...g, ...patch })),
    setCurrent: (id: string, value: number | null) => edit(id, g => setCurrent(g, value, todayStr())),
    // 달력의 막대에서 부른다 — 스위치를 다시 누르면 되니 알리지 않는다
    linkProject: (project: string, id: string | undefined) => save(all => linkProject(all, project, id)),
    remove: (g: Goal) => change(g.text, all => all.filter(x => x.id !== g.id)),
    board,
    addToBoard: (name: string, items: BoardItem[]) => changeBoard(name, all => [...all, ...items], 'changed'),
    updateOnBoard: (name: string, id: string, patch: Partial<BoardItem>) => changeBoard(name, all => all.map(t => t.id === id ? { ...t, ...patch } : t), 'changed'),
    removeFromBoard: (name: string, id: string) => changeBoard(name, all => all.filter(t => t.id !== id)),
  }
}
export type Roadmap = ReturnType<typeof useRoadmap>
