// 로드맵 — 해마다 하나. 목표는 돈·나·사람 세 갈래에 한 번에 하나씩 둔다
export const AREAS = ['money', 'me', 'people'] as const
export type Area = (typeof AREAS)[number]

// 입체 아이콘의 모양 — orbShader.ts 가 이 차례로 그린다
export const SHAPES = ['coin', 'drop', 'duo', 'heart', 'star', 'flower', 'cloud', 'ring', 'moon', 'planet'] as const
export type Shape = (typeof SHAPES)[number]

// 목표를 재는 방법 — 화면에서는 꾸준히 하기(sum, date)와 수치 달성하기(change) 둘이다. until 은 끝나는 달 'YYYY-MM'
export type Plan =
  // 수치 달성하기 — 처음 hold 달은 from 에 머문다. steps 는 직접 고친 달 끝의 숫자('YYYY-MM' → 값), check 는 직접 고친 6주차 기준
  | { kind: 'change'; from: number; to: number; unit: string; until: string; hold: number; steps?: Record<string, number>; check?: number }
  // 꾸준히 하기 — 일주일에 per 만큼, monthly 면 한 달에
  | { kind: 'sum'; per: number; unit: string; until: string; monthly?: true }
  // 꾸준히 하기, 날을 정한 것 — 매달 nth 번째 dow 요일 (0 일요일 ~ 6 토요일)
  | { kind: 'date'; nth: number; dow: number; until: string }
export type PlanKind = Plan['kind']

// 적은 숫자 — 바꾸기는 그날 잰 값, 쌓기는 그 주에 한 수, 정한 날은 해낸 날(1)
export type Mark = { date: string; value: number }

export interface Goal {
  id: string
  link?: string     // 달력의 일정이 닿는 이름 — 다음 해로 이어 가도 같다 (없으면 id)
  area: Area
  name: string
  why?: string      // 왜 하나, 막히면(when) 이렇게 한다(then) — 지금은 판에 쓴다. 전에 적은 것만 남아 있다
  when?: string
  then?: string
  lite?: string     // 가볍게 하는 주에 할 만큼
  from?: string     // 해 중간에 시작한 목표의 첫날 (없으면 1월 1일)
  ended?: string    // 이루어서 일찍 끝낸 날
  plan: Plan
  log?: Mark[]      // 날짜 차례로, 하루에 하나
}

// 주간 점검에 적은 글 — date 는 그 주의 첫날
export interface WeekNote {
  date: string
  helped?: string
  blocked?: string
  change?: string
}

export interface Roadmap {
  id: string           // 해 'YYYY'
  start: string        // 첫 주가 시작하는 날. 고르지 않으면 해로 정해진다 (calendar/roadmap.ts 의 firstStart)
  picked?: true        // start 를 직접 골랐다
  goals: Goal[]
  notes?: WeekNote[]
  light?: string[]     // 가볍게 하는 주의 첫날들
  carry?: { from: string; to: string }[]  // 다음 해로 가져가는 것 (지난해 → 올해)
}

// 로드맵의 판에 놓은 것 — 자리와 크기는 폭이 BOARD_WIDTH 인 판에서의 값 (calendar/board.ts)
export interface BoardItem {
  id: string
  year: string
  x: number
  y: number
  w: number
  turn: number       // 기울기 (도)
  z: number          // 큰 것이 위에
  photo?: string     // 사진 파일 이름 (main/photos.ts)
  ratio?: number     // 사진의 높이 / 폭
  text?: string
  size?: number      // 글자 크기
  paper?: number     // 종이 스티커의 색 (PAPERS 의 차례). 없으면 종이 없는 손글씨
  area?: Area        // 입체 아이콘
  shape?: Shape      // 그 모양. 없으면 갈래마다 정한 것 (calendar/board.ts 의 shapeOf)
  why?: true         // 전에 처음부터 놓았던 손글씨 — 왜 하나
  stuck?: true       // 전에 처음부터 놓았던 손글씨 — 막히면 이렇게
}
