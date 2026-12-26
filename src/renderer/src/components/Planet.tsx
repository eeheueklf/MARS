import { useId, type CSSProperties } from 'react'

// 앱 아이콘의 행성과 달 — 꾸밈이라 화면 낭독기에는 읽히지 않는다.
// color: 세 층과 달의 바탕이 되는 색 (App.css 의 .planet 이 나머지 색을 만든다) · working: 코딩 작업 중 (달이 돈다)
export function Planet({ color, working, size }: { color: string; working: boolean; size: number }) {
  const id = useId()
  const gradient = (name: string) => (
    <linearGradient id={`${id}${name}`} x2="0" y2="1">
      <stop stopColor={`var(--${name}-top)`} />
      <stop offset="1" stopColor={`var(--${name})`} />
    </linearGradient>
  )
  return (
    <svg className="planet" style={{ '--planet': color } as CSSProperties} viewBox="8 8 50 48" width={size} height={size * 48 / 50} aria-hidden="true">
      <defs>
        <clipPath id={`${id}clip`}><circle cx="32" cy="34" r="20" /></clipPath>
        {gradient('planet-1')}
        {gradient('planet-2')}
        {gradient('moon')}
        {/* 진한 층은 아래가 행성 밖으로 나가므로 색을 행성의 위아래에 맞춘다 */}
        <linearGradient id={`${id}planet-3`} gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="54">
          <stop stopColor="var(--planet-3-top)" />
          <stop offset="1" stopColor="var(--planet-3)" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="34" r="20" fill={`url(#${id}planet-1)`} />
      <g clipPath={`url(#${id}clip)`}>
        <circle className="planet-layer" cx="40" cy="46.5" r="23.2" fill={`url(#${id}planet-2)`} />
        <circle className="planet-layer" cx="44.6" cy="54.1" r="22.8" fill={`url(#${id}planet-3)`} />
      </g>
      <circle cx="32" cy="34" r="20" className="planet-edge" />
      <circle cx="48.5" cy="17.5" r="7" className={`planet-moon${working ? ' orbit' : ''}`} fill={`url(#${id}moon)`} />
    </svg>
  )
}
