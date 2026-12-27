import { AREAS, SHAPES, type Area, type BoardItem, type Goal, type Shape } from '../types/goal'

// 로드맵의 판 — 사진, 글, 입체 아이콘을 놓는 자리의 규칙 (화면은 RoadmapBoard.tsx)

export const BOARD_WIDTH = 1000   // 판의 폭 — 창 크기에 맞춰 통째로 늘이고 줄인다
export const BOARD_HEIGHT = 460   // 적어도 이만큼. 아래에 더 놓으면 늘어난다
export const MAX_PHOTOS = 40      // 한 해에
const EDGE = 32                   // 판 밖으로 끌어도 이만큼은 남는다
const MARGIN = 16
const STEP = 20                   // 빈자리를 찾는 간격
const TITLE = { x: 320, y: 20, w: 360, h: 130 }  // 해의 숫자가 놓인 곳

type Box = { x: number; y: number; w: number; h: number }
type Place = Pick<BoardItem, 'x' | 'y' | 'w' | 'turn' | 'size' | 'area'>

const ORB = 176
const ORB_AT: Record<Area, { x: number; y: number }> = { money: { x: 222, y: 118 }, me: { x: 330, y: 268 }, people: { x: 640, y: 156 } }

// 입체 아이콘의 모양 — 고르지 않았거나 모르는 모양이면 갈래의 차례대로 동전, 물방울, 붙은 두 공
export const shapeOf = (t: Pick<BoardItem, 'area' | 'shape'>): Shape =>
  SHAPES.find(s => s === t.shape) ?? SHAPES[AREAS.indexOf(t.area!)]

export const topZ = (items: BoardItem[]): number => Math.max(0, ...items.map(t => t.z))

// 놓인 것의 높이 — 그려 보지 않고 어림한다
function heightOf(t: BoardItem): number {
  if (t.area) return t.w
  if (t.ratio) return t.w * t.ratio
  return (t.text ?? '').split('\n').length * (t.size ?? 16) * 1.45 + 10
}

// 다른 것과 가장 덜 겹치는 자리 — 빈자리가 있으면 거기, 꽉 찼으면 조금 겹쳐 붙인다
export function freeSpot(items: BoardItem[], w: number, h: number): Pick<BoardItem, 'x' | 'y'> {
  const boxes: Box[] = [TITLE, ...items.map(t => ({ x: t.x, y: t.y, w: t.w, h: heightOf(t) }))]
  const overlap = (x: number, y: number) => boxes.reduce((sum, b) =>
    sum + Math.max(0, Math.min(x + w, b.x + b.w) - Math.max(x, b.x) + MARGIN) * Math.max(0, Math.min(y + h, b.y + b.h) - Math.max(y, b.y) + MARGIN), 0)
  let best = { x: MARGIN, y: MARGIN, cost: Infinity }
  for (let y = MARGIN; y <= Math.max(MARGIN, BOARD_HEIGHT - h); y += STEP) {
    for (let x = MARGIN; x + w <= BOARD_WIDTH; x += STEP) {
      const cost = overlap(x, y)
      if (cost < best.cost) best = { x, y, cost }
    }
  }
  return { x: best.x, y: best.y }
}

// 처음부터 놓여 있는 손글씨 — '왜'와 '막히면'. 쓰기 전에는 text 가 없어 예시가 보이고, 떼면 text 를 비워 남긴다
export const isNote = (t: BoardItem): boolean => !!t.why || !!t.stuck

// 그해의 판에 보일 것 — 옮긴 적 없는 입체 아이콘과 손글씨는 처음 자리에 둔다. 옮기면 그 자리가 저장된다.
// 전에 목표에 적어 둔 이유와 막혔을 때의 글이 있으면 예시 대신 그것을 보인다
export function boardOf(all: BoardItem[], year: string, withGoals: boolean, goals: Goal[] = []): BoardItem[] {
  const own = all.filter(t => t.year === year)
  if (!withGoals) return own.filter(t => !t.area && !isNote(t))
  const orbs = AREAS.filter(a => !own.some(t => t.area === a)).map((area, i): BoardItem => ({ id: `${year}:${area}`, year, area, ...ORB_AT[area], w: ORB, turn: 0, z: 1 + i }))
  const why: BoardItem = own.find(t => t.why) ?? { id: `${year}:why`, year, why: true, x: 545, y: 352, w: 220, size: 24, turn: -4, z: 5 }
  const stuck: BoardItem = own.find(t => t.stuck) ?? { id: `${year}:stuck`, year, stuck: true, x: 770, y: 356, w: 220, size: 24, turn: 2, z: 6 }
  const lines = (texts: (string | undefined)[]) => texts.filter(Boolean).join('\n') || undefined
  const notes = [
    { ...why, text: why.text ?? lines(goals.map(g => g.why)) },
    { ...stuck, text: stuck.text ?? lines(goals.map(g => [g.when, g.then].filter(Boolean).join(' → '))) },
  ].filter(t => t.text !== '')
  return [...orbs, ...notes, ...own.filter(t => !isNote(t))]
}

// 놓인 것을 고친다 — 처음 자리에 있던 것이면 이때 기록에 넣는다
export const patchItem = (all: BoardItem[], item: BoardItem, patch: Partial<BoardItem>): BoardItem[] =>
  all.some(t => t.id === item.id) ? all.map(t => t.id === item.id ? { ...t, ...patch } : t) : [...all, { ...item, ...patch }]

// 옮긴 자리 — 잃어버리지 않게 판 안에 조금은 걸친다
export function movedTo(t: Place, dx: number, dy: number): Pick<BoardItem, 'x' | 'y'> {
  return { x: Math.round(Math.min(BOARD_WIDTH - EDGE, Math.max(EDGE - t.w, t.x + dx))), y: Math.round(Math.max(0, t.y + dy)) }
}

// 모서리를 끌어 키우고 돌린다 — 가운데는 그대로. scale 은 처음 크기의 몇 배, by 는 돌린 각도.
// 거의 바로 서면 똑바로 세운다. 입체 아이콘은 돌리지 않는다
export function turned(t: Place, height: number, scale: number, by: number): Pick<Place, 'x' | 'y' | 'w' | 'turn' | 'size'> {
  const min = t.area ? 90 : 48
  const k = Math.min(BOARD_WIDTH / t.w, Math.max(min / t.w, scale))
  const turn = t.area ? 0 : ((t.turn + by + 180) % 360 + 360) % 360 - 180
  return {
    x: Math.round(t.x + t.w * (1 - k) / 2),
    y: Math.round(Math.max(0, t.y + height * (1 - k) / 2)),
    w: Math.round(t.w * k),
    turn: Math.abs(turn) < 2.5 ? 0 : Math.round(turn * 10) / 10,
    ...(t.size ? { size: Math.round(t.size * k * 10) / 10 } : {}),
  }
}
