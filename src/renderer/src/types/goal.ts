// 로드맵의 목표 — 방향 문장도 같은 목록에 하나로 담는다 (백업·되돌리기가 목록 파일을 다루므로)
export type Tier = 'direction' | 'life' | 'years' | 'now'

// 숫자를 고친 날과 그 값 — 하루에 하나, 날짜 차례로
export type Mark = { date: string; value: number }

export interface Goal {
  id: string
  tier: Tier
  text: string
  unit?: string     // '명', '편'
  target?: number   // 목표 숫자
  log?: Mark[]      // 지금까지의 숫자 — 마지막 것이 지금 숫자다
  projects?: string[]  // 이 프로젝트의 코딩 작업은 모두 이 목표에 닿는다
}
