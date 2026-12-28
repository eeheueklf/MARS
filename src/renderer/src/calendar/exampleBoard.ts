import book from './example/book.webp'
import desk from './example/desk.webp'
import note from './example/note.webp'
import open from './example/open.webp'
import salad from './example/salad.webp'
import sea from './example/sea.webp'
import tulip from './example/tulip.webp'
import type { Area, BoardItem } from '../types/goal'

// "예시로 채워 보기"가 판에 놓는 자리 — 사진은 모두 정사각형이고 뒤의 것이 위에 겹친다.
// 출처는 THIRD_PARTY_LICENSES.txt

type Spot = Pick<BoardItem, 'x' | 'y' | 'turn'>

export const EXAMPLE_PHOTOS: (Spot & { src: string; w: number })[] = [
  { src: note, x: 0, y: 24, w: 146, turn: -5 },
  { src: desk, x: 112, y: 14, w: 150, turn: 4 },
  { src: book, x: 18, y: 172, w: 184, turn: -3 },
  { src: sea, x: 478, y: 256, w: 166, turn: -3 },
  { src: open, x: 622, y: 300, w: 144, turn: 4 },
  { src: tulip, x: 822, y: 14, w: 160, turn: 4 },
  { src: salad, x: 804, y: 184, w: 184, turn: -3 },
]
export const EXAMPLE_STICKERS: Record<Area, Spot> = {
  money: { x: 84, y: 150, turn: -3 },
  me: { x: 464, y: 376, turn: 2 },
  people: { x: 756, y: 156, turn: -3 },
}
export const EXAMPLE_NOTES: Record<'hand' | 'paper', Spot & Pick<BoardItem, 'w' | 'size' | 'paper'>> = {
  hand: { x: 30, y: 376, w: 260, size: 34, turn: -4 },
  paper: { x: 700, y: 412, w: 170, size: 17, turn: 3, paper: 0 },
}
