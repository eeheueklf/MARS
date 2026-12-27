import { type RefObject, useLayoutEffect } from 'react'

const GAP = 6

// 연 버튼의 아래나 위에 띄운다 — 사이드바가 스크롤되는 칸이라 밖에 그리는 것들. 달력을 펼치면 높이가 달라지니 그때마다 다시 잰다
export function useBeside(ref: RefObject<HTMLElement | null>, opener: HTMLElement): void {
  useLayoutEffect(() => {
    const el = ref.current!
    const place = () => {
      const at = opener.getBoundingClientRect()
      const h = el.offsetHeight
      const below = at.bottom + GAP
      el.style.top = `${Math.max(GAP, below + h <= innerHeight - GAP ? below : Math.min(at.top - GAP - h, innerHeight - GAP - h))}px`
    }
    place()
    const ob = new ResizeObserver(place)
    ob.observe(el)
    return () => ob.disconnect()
  }, [ref, opener])
}
