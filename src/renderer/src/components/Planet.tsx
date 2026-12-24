import { useId } from 'react'

// calm: 평소 · happy: 할 일을 막 끝냈다 · nap: 오늘 할 일이 없다 · work: 코딩 작업 중 (달이 돈다) · late: 늦은 밤
export type PlanetMood = 'calm' | 'happy' | 'nap' | 'work' | 'late'

const EYES: Record<PlanetMood, JSX.Element> = {
  calm: <><ellipse className="fill" cx="25.5" cy="33" rx="2.4" ry="3.2" /><ellipse className="fill" cx="37.5" cy="33" rx="2.4" ry="3.2" /></>,
  work: <><ellipse className="fill" cx="25.5" cy="33" rx="2.4" ry="3.2" /><ellipse className="fill" cx="37.5" cy="33" rx="2.4" ry="3.2" /></>,
  happy: <path d="M22.5 34q3-4.5 6 0M34.5 34q3-4.5 6 0" />,
  nap: <path d="M22.5 33q3 2.8 6 0M34.5 33q3 2.8 6 0" />,
  late: <path className="fill" d="M22.3 32.5h6.4a3.2 3.2 0 0 1-6.4 0zM34.3 32.5h6.4a3.2 3.2 0 0 1-6.4 0z" />,
}

const MOUTH: Record<PlanetMood, JSX.Element> = {
  calm: <path d="M28.5 40.5q3 2.6 6 0" />,
  work: <path d="M28.5 40.5q3 2.6 6 0" />,
  happy: <path className="fill" d="M26.5 38.5h10q-.8 6-5 6t-5-6z" />,
  nap: <ellipse className="fill" cx="31.5" cy="40" rx="1.6" ry="2" />,
  late: <path d="M29 41h5" />,
}

// 앱 아이콘의 행성과 달에 얼굴을 그린 것 — 꾸밈이라 화면 낭독기에는 읽히지 않는다
export function Planet({ mood, size }: { mood: PlanetMood; size: number }) {
  const clip = useId()
  return (
    <svg className={`planet ${mood}`} viewBox="8 8 50 48" width={size} height={size * 48 / 50} aria-hidden="true">
      <clipPath id={clip}><circle cx="32" cy="34" r="20" /></clipPath>
      <circle cx="32" cy="34" r="20" className="planet-1" />
      <g clipPath={`url(#${clip})`}>
        <circle cx="42" cy="46" r="26" className="planet-2" />
        <circle cx="48" cy="58" r="27" className="planet-3" />
      </g>
      <circle cx="32" cy="34" r="20" className="planet-edge" />
      <g className="planet-face">{EYES[mood]}{MOUTH[mood]}</g>
      <circle cx="49" cy="17" r="6" className="planet-moon" />
    </svg>
  )
}
