// 지금 시각 행성의 색 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planetColor } from '../src/renderer/src/calendar/planetColor.ts'
import { EVENT_COLORS } from '../src/renderer/src/types/todo.ts'

const at = (h, m = 0) => EVENT_COLORS.indexOf(planetColor(h * 60 + m))

test('행성의 색 — 시간대가 시작하는 시각부터 끝나기 1분 전까지 같은 색', () => {
  // [시작, 끝, 팔레트 자리]
  const slots = [[0, 5, 0], [5, 7, 5], [7, 10, 3], [10, 14, 4], [14, 17, 1], [17, 19, 6], [19, 21, 2], [21, 24, 7]]
  for (const [from, to, color] of slots) {
    assert.equal(at(from), color, `${from}시`)
    assert.equal(at(to - 1, 59), color, `${to - 1}시 59분`)
  }
})
