import { EVENT_COLORS } from '../types/todo'

const [GRAY, BLUE, RED, YELLOW, GREEN, PINK, ORANGE, PURPLE] = EVENT_COLORS

// 시간대가 끝나는 시각 → 그때까지 행성의 색 (팔레트의 원래 색)
const TONES: Array<[number, string]> = [
  [5, GRAY], [7, PINK], [10, YELLOW], [14, GREEN], [17, BLUE], [19, ORANGE], [21, RED], [24, PURPLE],
]

export const planetColor = (min: number): string => TONES.find(([end]) => min < end * 60)?.[1] ?? PURPLE
