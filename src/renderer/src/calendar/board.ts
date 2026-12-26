import type { BoardItem, Goal, PieceKind } from '../types/goal'

// 로드맵의 판 — 사진, 글, 목표를 놓는 자리의 규칙 (화면은 RoadmapBoard.tsx)

export const BOARD_WIDTH = 1000     // 판의 폭 — 창 크기에 맞춰 통째로 늘이고 줄인다
export const MAX_PHOTOS = 40        // 사진은 기록 파일에 그대로 담기고 날마다 백업되니 한없이 두지 않는다
const EDGE = 32                     // 판 밖으로 끌어도 이만큼은 남는다
const MARGIN = 20                   // 빈자리를 찾을 때 판의 가장자리와 다른 것에서 띄우는 만큼

// 조각의 처음 폭과 어림한 높이 — 폭을 바꾸면 안의 글자도 같은 비율로 커진다
export const PIECE: Record<PieceKind, { w: number; h: number }> = {
  title: { w: 640, h: 64 },
  goal: { w: 440, h: 150 },
  week: { w: 320, h: 220 },
  graph: { w: 350, h: 270 },
}

type Place = Pick<BoardItem, 'x' | 'y' | 'w' | 'turn' | 'size' | 'kind'>

export const topZ = (items: BoardItem[]): number => Math.max(0, ...items.map(t => t.z))

// 놓인 것의 높이 — 그려 보지 않고 어림한다
function heightOf(t: BoardItem): number {
  if (t.kind) return PIECE[t.kind].h * t.w / PIECE[t.kind].w
  if (t.ratio) return t.w * t.ratio
  return (t.text ?? '').split('\n').length * (t.size ?? 16) * 1.45 + 4
}

// 다른 것과 겹치지 않는 자리 — from 높이부터 왼쪽 위에서 차례로 찾는다
export function freeSpot(items: BoardItem[], w: number, h: number, from = 0): Pick<BoardItem, 'x' | 'y'> {
  const hits = (x: number, y: number) => items.some(t =>
    x < t.x + t.w + MARGIN && t.x < x + w + MARGIN && y < t.y + heightOf(t) + MARGIN && t.y < y + h + MARGIN)
  for (let y = Math.max(MARGIN, Math.round(from)); ; y += MARGIN) {
    for (let x = MARGIN; x + w <= BOARD_WIDTH; x += MARGIN) if (!hits(x, y)) return { x, y }
  }
}

// 새 조각 — 빈자리에 놓는다
export function newPiece(items: BoardItem[], id: string, kind: PieceKind, goal: string, from?: number): BoardItem {
  const { w, h } = PIECE[kind]
  return { id, kind, goal, w, turn: 0, z: topZ(items) + 1, ...freeSpot(items, w, h, from) }
}

// 판에 보일 것 — 자리가 없는 목표(판이 생기기 전에 적은 것)는 빈자리에 놓는다. 판을 고칠 때 그 자리도 함께 저장된다
export function placed(goals: Goal[], board: BoardItem[]): BoardItem[] {
  const has = new Set(board.filter(t => t.kind === 'goal' || t.kind === 'title').map(t => t.goal))
  const missing = goals.filter(g => !has.has(g.id))
  if (!missing.length) return board
  const isTitle = (g: Goal) => g.tier === 'direction'
  return [...missing.filter(isTitle), ...missing.filter(g => !isTitle(g))]
    .reduce((all, g) => [...all, newPiece(all, `goal:${g.id}`, isTitle(g) ? 'title' : 'goal', g.id)], board)
}

// 옮긴 자리 — 잃어버리지 않게 판 안에 조금은 걸친다. 창이 넓으면 보이는 폭(width)까지 놓을 수 있다
export function movedTo(t: Place, dx: number, dy: number, width = BOARD_WIDTH): Pick<BoardItem, 'x' | 'y'> {
  return { x: Math.round(Math.min(Math.max(BOARD_WIDTH, width) - EDGE, Math.max(EDGE - t.w, t.x + dx))), y: Math.round(Math.max(0, t.y + dy)) }
}

// 모서리를 끌어 키우고 돌린다 — 가운데는 그대로. scale 은 처음 크기의 몇 배, by 는 돌린 각도.
// 거의 바로 서면 똑바로 세운다
export function turned(t: Place, height: number, scale: number, by: number): Pick<Place, 'x' | 'y' | 'w' | 'turn' | 'size'> {
  const min = t.kind ? PIECE[t.kind].w / 2 : 48  // 글자를 읽을 수 있을 만큼
  const k = Math.min(BOARD_WIDTH / t.w, Math.max(min / t.w, scale))
  const turn = ((t.turn + by + 180) % 360 + 360) % 360 - 180
  return {
    x: Math.round(t.x + t.w * (1 - k) / 2),
    y: Math.round(Math.max(0, t.y + height * (1 - k) / 2)),
    w: Math.round(t.w * k),
    turn: Math.abs(turn) < 2.5 ? 0 : Math.round(turn * 10) / 10,
    ...(t.size ? { size: Math.round(t.size * k * 10) / 10 } : {}),
  }
}
