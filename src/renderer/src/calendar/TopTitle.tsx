import { useLayoutEffect, useRef, useState } from 'react'

interface Props {
  full: string   // 보통 쓰는 제목 (2026년 12월)
  short: string  // 자리가 모자랄 때 (12월) — 연도는 왼쪽 작은 달력에 있다
}

// 상단 바 제목 — 다 들어가지 않으면 잘라 내는 대신 짧은 제목으로 바꾼다.
// 긴 제목은 짧은 제목을 보일 때도 자리를 차지한 채 숨어 있다: 넓이가 어느 제목을 보이는지에 따라 달라지지 않아 둘 사이를 오가지 않는다
export function TopTitle({ full, short }: Props) {
  const ref = useRef<HTMLHeadingElement>(null)
  const fullRef = useRef<HTMLSpanElement>(null)
  const [cut, setCut] = useState(false)
  useLayoutEffect(() => {
    const measure = () => setCut(fullRef.current!.offsetWidth > ref.current!.clientWidth + 1)
    measure()
    const ob = new ResizeObserver(measure)
    ob.observe(ref.current!)
    ob.observe(fullRef.current!)  // 글꼴이 늦게 들어와도 다시 잰다
    return () => ob.disconnect()
  }, [full])
  return (
    <h1 ref={ref} className={`cal-title${cut ? ' cut' : ''}`} aria-label={full} title={cut ? full : undefined}>
      <span ref={fullRef} className="cal-title-full">{full}</span>
      {cut && <span className="cal-title-short">{short}</span>}
    </h1>
  )
}
