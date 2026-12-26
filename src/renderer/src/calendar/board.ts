import type { BoardItem } from '../types/goal'

// 로드맵의 판 — 사진과 글을 놓는 자리의 규칙 (화면은 RoadmapBoard.tsx)

export const BOARD_WIDTH = 760      // 판의 폭 — 창 크기에 맞춰 통째로 늘이고 줄인다
export const MAX_PHOTOS = 40        // 사진은 기록 파일에 그대로 담기고 날마다 백업되니 한없이 두지 않는다
const EDGE = 32                     // 판 밖으로 끌어도 이만큼은 남는다
const MIN_W = 48

type Place = Pick<BoardItem, 'x' | 'y' | 'w' | 'turn' | 'size'>

export const topZ = (items: BoardItem[]): number => Math.max(0, ...items.map(t => t.z))

// 옮긴 자리 — 잃어버리지 않게 판 안에 조금은 걸친다
export function movedTo(t: Place, dx: number, dy: number): Pick<BoardItem, 'x' | 'y'> {
  return { x: Math.round(Math.min(BOARD_WIDTH - EDGE, Math.max(EDGE - t.w, t.x + dx))), y: Math.round(Math.max(0, t.y + dy)) }
}

// 모서리를 끌어 키우고 돌린다 — 가운데는 그대로. scale 은 처음 크기의 몇 배, by 는 돌린 각도.
// 거의 바로 서면 똑바로 세운다
export function turned(t: Place, height: number, scale: number, by: number): Place {
  const k = Math.min(BOARD_WIDTH / t.w, Math.max(MIN_W / t.w, scale))
  const turn = ((t.turn + by + 180) % 360 + 360) % 360 - 180
  return {
    x: Math.round(t.x + t.w * (1 - k) / 2),
    y: Math.round(Math.max(0, t.y + height * (1 - k) / 2)),
    w: Math.round(t.w * k),
    turn: Math.abs(turn) < 2.5 ? 0 : Math.round(turn * 10) / 10,
    ...(t.size ? { size: Math.round(t.size * k * 10) / 10 } : {}),
  }
}
