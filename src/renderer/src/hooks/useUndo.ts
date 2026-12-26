import { useCallback, useEffect, useState } from 'react'

export const UNDO_MS = 8000

// 방금 지우거나 바꾼 것 하나 — name: 알림에 적을 이름, restore: 되돌린다, id: 달력에 있던 것이면 그 일정, what: 지운 것이 아니라 바꾼 것·복제한 것.
// merge 가 바로 앞의 것과 같으면 하나로 합친다 (시각을 ↑ 로 거푸 바꾼 것 등)
export type Deleted = { name: string; restore: () => void; id?: string; what?: 'changed' | 'copied'; merge?: string }

// 지우거나 바꾼 것 되돌리기 — 알림이 떠 있는 동안만 되돌릴 수 있다 (한참 뒤의 Ctrl+Z 가 잊고 있던 것을 되살리지 않게).
// 잇달아 지우면 쌓아 두고 마지막 것부터 하나씩 되돌린다. 하나 지우거나 되돌릴 때마다 시간을 새로 센다
// keep 이면 시간이 지나도 남는다 (로드맵을 열어 둔 동안 — 막대에 되돌리기 버튼이 늘 있다)
export function useUndo(onRestored: (id: string) => void, keep: boolean) {
  const [stack, setStack] = useState<Deleted[]>([])
  const [held, setHeld] = useState(false)  // 알림에 마우스나 포커스가 있는 동안은 사라지지 않는다

  useEffect(() => {
    if (!stack.length || held || keep) return
    const id = setTimeout(() => setStack([]), UNDO_MS)
    return () => clearTimeout(id)
  }, [stack, held, keep])

  const last = stack.at(-1)
  // 지운 것이 없으면(보기 전용 등) 알리지 않는다
  const push = useCallback((d: Deleted | null) => { 
    if (!d) return
    setStack(s => {
      const prev = s.at(-1)
      if (!prev || !d.merge || prev.merge !== d.merge) return [...s, d]
      return [...s.slice(0, -1), { ...prev, restore: () => { d.restore(); prev.restore() } }]
    })
  }, [])
  const undo = () => {
    if (!last) return
    last.restore()
    if (last.id) onRestored(last.id)
    setStack(s => s.slice(0, -1))
    setHeld(false)  // 알림이 사라지면 마우스가 떠났다는 이벤트가 오지 않는다
  }
  return { last, count: stack.length, push, undo, hold: setHeld }
}
