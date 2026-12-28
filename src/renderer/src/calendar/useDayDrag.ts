import { PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import { Todo } from '../types/todo'
import { parseOccurrence } from '../../../shared/repeat'
import { daysBetween } from '../utils/date'
import { VIEW_ONLY } from '../hooks/useRecords'

const DRAG_THRESHOLD = 4

interface Drag {
  todo: Todo
  day: string   // 잡은 칸의 날짜 — 여러 날 일정은 잡은 날 기준으로 옮긴다
  x0: number
  y0: number
  moved: boolean
  copy: boolean      // Ctrl 을 누르고 있다 — 옮기지 않고 복제한다
  stretch?: boolean  // 옮기기가 아니라 끝 날짜 늘리기·줄이기 (칩의 오른쪽 끝을 잡았다)
}

// 날짜 칸 사이로 칩(종일 일정·할 일·월 보기 일정)을 끌어 옮긴다.
// 놓을 곳은 data-day 속성이 있는 가장 가까운 요소로 찾는다.
// Ctrl 을 누른 채 놓으면 옮기지 않고 그 날에 복제한다.
// 거의 움직이지 않고 떼면 클릭으로 보고 onTap.
// 종일 일정은 칩의 오른쪽 끝을 끌어 끝 날짜를 바꾼다 (startStretch) — 끄는 동안은 stretchId·stretchEnd 로 미리 보여 주고, 떼면 onStretch.
export function useDayDrag(
  onTap: (t: Todo) => void,
  onDrop: (t: Todo, deltaDays: number, copy: boolean) => void,
  onStretch: (t: Todo, end: string) => void,
) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const [overDay, setOverDay] = useState<string | null>(null)

  const handlers = useRef({ move: (_: PointerEvent) => {}, up: (_: PointerEvent) => {}, key: (_: KeyboardEvent) => {} })
  handlers.current.move = (e: PointerEvent) => {
    if (!drag) return
    if (!drag.moved) {
      if (VIEW_ONLY) return  // 옮기지 않는다 — 떼면 선택
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_THRESHOLD) return
      setDrag({ ...drag, moved: true, copy: e.ctrlKey })
    }
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-day]')
    setOverDay(el?.dataset.day ?? null)
  }
  handlers.current.key = e => {
    if (drag && e.key === 'Control') setDrag({ ...drag, copy: e.type === 'keydown' })
  }
  handlers.current.up = e => {
    if (!drag) return
    setDrag(null)
    setOverDay(null)
    if (e.type !== 'pointerup') return
    if (!drag.moved) { onTap(drag.todo); return }
    if (!overDay) return
    if (drag.stretch) { onStretch(drag.todo, overDay); return }
    const delta = daysBetween(drag.day, overDay)
    if (delta !== 0) onDrop(drag.todo, delta, e.ctrlKey)
  }

  useEffect(() => {
    const move = (e: PointerEvent) => handlers.current.move(e)
    const up = (e: PointerEvent) => handlers.current.up(e)
    const key = (e: KeyboardEvent) => handlers.current.key(e)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [])

  const start = (e: ReactPointerEvent, todo: Todo, day: string) => {
    if (e.button !== 0) return
    e.stopPropagation()  // 칸의 '새 일정 만들기'로 이어지지 않게
    if (todo.kind !== 'event' && parseOccurrence(todo.id)) return  // 반복 할 일의 하루는 옮길 수 없다
    setDrag({ todo, day, x0: e.clientX, y0: e.clientY, moved: false, copy: e.ctrlKey })
  }
  const startStretch = (e: ReactPointerEvent, todo: Todo) => {
    if (e.button !== 0) return
    e.stopPropagation()  // 칩 옮기기·칸의 '새 일정 만들기'로 이어지지 않게
    setDrag({ todo, day: todo.date!, x0: e.clientX, y0: e.clientY, moved: false, copy: false, stretch: true })
  }

  return {
    draggingId: drag?.moved && !drag.stretch && !drag.copy ? drag.todo.id : null,
    copying: !!drag?.moved && !drag.stretch && drag.copy,
    overDay: drag?.moved && !drag.stretch ? overDay : null,
    stretchId: drag?.moved && drag.stretch && overDay ? drag.todo.id : null,
    stretchEnd: drag?.moved && drag.stretch ? overDay : null,
    start,
    startStretch,
  }
}
