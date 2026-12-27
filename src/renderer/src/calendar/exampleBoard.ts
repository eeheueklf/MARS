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
  { src: note, x: 2, y: 24, w: 136, turn: -4 },
  { src: desk, x: 122, y: 40, w: 136, turn: 3 },
  { src: book, x: 58, y: 150, w: 136, turn: 2 },
  { src: sea, x: 486, y: 216, w: 136, turn: -3 },
  { src: open, x: 596, y: 308, w: 130, turn: 3 },
  { src: tulip, x: 826, y: 34, w: 136, turn: 4 },
  { src: salad, x: 822, y: 212, w: 136, turn: -3 },
]
export const EXAMPLE_STICKERS: Record<Area, Spot> = {
  money: { x: 60, y: 268, turn: -3 },
  me: { x: 468, y: 340, turn: 2 },
  people: { x: 770, y: 180, turn: -3 },
}
export const EXAMPLE_NOTES: Record<'hand' | 'paper', Spot & Pick<BoardItem, 'w' | 'size' | 'paper'>> = {
  hand: { x: 30, y: 340, w: 260, size: 34, turn: -4 },
  paper: { x: 690, y: 398, w: 170, size: 17, turn: 3, paper: 0 },
}
