import { useRecords } from './useRecords'
import type { Deleted } from './useUndo'
import type { Goal, Tier } from '../types/goal'
import { pickRemoved, putBack } from '../utils/restore'
import { todayStr } from '../utils/date'
import { addGoal, linkProject, setCurrent, setDirection } from '../calendar/roadmap'

// 로드맵 — 방향 문장과 목표. 규칙은 calendar/roadmap.ts 에 있다
export function useRoadmap() {
  const [goals, save] = useRecords<Goal>(window.api.loadRoadmap, window.api.saveRoadmap)
  const edit = (id: string, change: (g: Goal) => Goal) => save(all => all.map(g => g.id === id ? change(g) : g))

  return {
    goals,
    add: (tier: Tier, text: string) => {
      const id = crypto.randomUUID()
      save(all => addGoal(all, id, tier, text))
    },
    setDirection: (text: string) => {
      const id = crypto.randomUUID()
      save(all => setDirection(all, id, text))
    },
    update: (id: string, patch: Partial<Goal>) => edit(id, g => ({ ...g, ...patch })),
    setCurrent: (id: string, value: number | null) => edit(id, g => setCurrent(g, value, todayStr())),
    linkProject: (project: string, id: string | undefined) => save(all => linkProject(all, project, id)),
    // 지우고, 되돌릴 방법을 돌려준다
    remove: (id: string): Deleted | null => {
      const removed = pickRemoved(goals, g => g.id === id)
      if (!removed.length) return null
      save(all => all.filter(g => g.id !== id))
      return { id, name: removed[0].item.text, restore: () => save(all => putBack(all, removed)) }
    },
  }
}
