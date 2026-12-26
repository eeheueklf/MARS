// 숫자를 고친 날과 그 값 — 하루에 하나, 날짜 차례로
export type Mark = { date: string; value: number }

// 로드맵의 목표 — 놓인 자리는 판의 조각(BoardItem)에 있다
export interface Goal {
  id: string
  tier?: string     // 'direction' 이면 숫자 없이 문장 하나 (예전 로드맵의 방향 문장 — 새로 만들지 않는다)
  text: string
  unit?: string     // '명', '편'
  target?: number   // 목표 숫자
  log?: Mark[]      // 지금까지의 숫자 — 마지막 것이 지금 숫자다
  projects?: string[]  // 이 프로젝트의 코딩 작업은 모두 이 목표에 닿는다
}

// 목표와 이어진 조각 — 방향 문장, 목표, 이번 주에 이어진 일정, 그래프
export type PieceKind = 'title' | 'goal' | 'week' | 'graph'

// 로드맵의 판에 놓은 것 (사진, 글, 목표와 이어진 조각) — 자리와 크기는 폭이 BOARD_WIDTH 인 판에서의 값 (calendar/board.ts)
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
  kind?: PieceKind
  goal?: string    // 조각의 목표 id — '' 이면 어느 목표에도 닿지 않은 일정 (week 만)
}
