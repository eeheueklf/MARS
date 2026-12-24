import { RefObject, useEffect } from 'react'

// 떠 있는 것 닫기 — 바깥을 누르거나 Esc 를 누르면. Esc 는 여기서 멈춰 뒤에 있는 것(선택·설정)은 그대로 둔다
// opener: 연 버튼이 ref 밖에 있으면 — 그 버튼을 다시 누른 것은 바깥으로 치지 않는다 (버튼이 스스로 여닫게)
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void, opener?: Element | null): void {
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !opener?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      e.stopPropagation()
    }
    // 달력의 블록은 pointerdown 을 위로 보내지 않으므로 내려가는 길에 듣는다
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, opener])
}
