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
  row?: number      // '지금'과 '3년' 목표의 줄 (0 ~ 2) — 같은 줄의 지금 목표가 3년 목표로 이어진다
  projects?: string[]  // 이 프로젝트의 코딩 작업은 모두 이 목표에 닿는다
}

// 로드맵의 판에 놓은 사진이나 글 — 자리와 크기는 폭이 BOARD_WIDTH 인 판에서의 값 (calendar/board.ts)
export interface BoardItem {
  id: string
  x: number
  y: number
  w: number
  turn: number     // 기울기 (도)
  z: number        // 큰 것이 위에
  src?: string     // 사진 — 줄여서 담은 data: 주소
  ratio?: number   // 사진의 높이 / 폭
  text?: string    // 글
  size?: number    // 글자 크기
}
