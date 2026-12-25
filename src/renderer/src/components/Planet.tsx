import { useId } from 'react'

// 파란 층은 오른쪽 아래(49, 59)에서 번지는 원이다 — 행성에 닿기 직전(9.5)부터 다 덮을 때(51)까지.
// 다 차기 전에는 세 색이 모두 남도록 진한 층은 88%에서 멈추고, 중간 층은 조금 앞서 간다
const radius = (p: number) => `${(9.5 + 41.5 * p).toFixed(1)}px`
const layers = (filled: number) => {
  const deep = filled < 1 ? filled * 0.88 : 1
  return { deep: radius(deep), mid: radius(1 - (1 - deep) ** 1.6) }
}

// 앱 아이콘의 행성과 달에 콩알 눈을 그린 것 — 꾸밈이라 화면 낭독기에는 읽히지 않는다.
// filled: 오늘 할 일을 끝낸 비율 0~1 · happy: 방금 하나를 끝냈다 · working: 코딩 작업 중 (달이 돈다)
export function Planet({ filled, happy, working, size }: { filled: number; happy: boolean; working: boolean; size: number }) {
  const id = useId()
  const { deep, mid } = layers(filled)
  const full = filled === 1
  const moon = full && happy ? ' lap' : working ? ' orbit' : ''
  const gradient = (name: string) => (
    <linearGradient id={`${id}${name}`} x2="0" y2="1">
      <stop stopColor={`var(--c-${name}-top)`} />
      <stop offset="1" stopColor={`var(--c-${name})`} />
    </linearGradient>
  )
  return (
    <svg className="planet" viewBox="8 8 50 48" width={size} height={size * 48 / 50} aria-hidden="true">
      <defs>
        <clipPath id={`${id}clip`}><circle cx="32" cy="34" r="20" /></clipPath>
        {gradient('planet-1')}
        {gradient('planet-2')}
        {gradient('moon')}
        {/* 진한 층은 원이 커져도 색이 밀리지 않게 행성의 위아래에 맞춘다 */}
        <linearGradient id={`${id}planet-3`} gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="54">
          <stop stopColor="var(--c-planet-3-top)" />
          <stop offset="1" stopColor="var(--c-planet-3)" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="34" r="20" fill={`url(#${id}planet-1)`} />
      <g clipPath={`url(#${id}clip)`}>
        <circle className="planet-layer" cx="49" cy="59" style={{ r: mid }} fill={`url(#${id}planet-2)`} />
        <circle className="planet-layer" cx="49" cy="59" style={{ r: deep }} fill={`url(#${id}planet-3)`} />
      </g>
      <circle cx="32" cy="34" r="20" className="planet-edge" />
      {/* 눈 — 파란색이 두 눈을 덮으면(3/4) 흰색으로 바뀐다 */}
      <g className={`planet-eyes${filled >= 0.75 ? ' light' : ''}`}>
        {happy || full ? <path d="M19.8 37.5q3.2-4.8 6.4 0M36.8 37.5q3.2-4.8 6.4 0" />
          : filled > 0 || working ? <><circle cx="23" cy="36" r="2.8" /><circle cx="40" cy="36" r="2.8" /></>
          : <path d="M20.5 36h5M37.5 36h5" />}
      </g>
      <circle cx="48.5" cy="17.5" r="7" className={`planet-moon${moon}`} fill={`url(#${id}moon)`} />
    </svg>
  )
}
