// 플래너 기록 → 달력 블록 변환 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { plannerToBlocks as toBlocks, activityRuns, cellKey } from '../src/renderer/src/types/planner.ts'

const labels = { study: '공부', exercise: '운동', meal: '식사', coding: '코딩', gaming: '게임' }
const plannerToBlocks = data => toBlocks(data, labels)

const brief = bs => bs.map(b => `${b.start}-${b.end} ${b.text}`)

test('이어진 같은 활동은 한 블록, 끊기거나 활동이 바뀌면 나눈다', () => {
  const blocks = plannerToBlocks({
    '2026-08-14': { actual: { '10:50': 'coding', '11:00': 'coding', '11:10': 'study', '11:30': 'study' } },
  })
  assert.deepEqual(brief(blocks), ['10:50-11:10 코딩', '11:10-11:20 공부', '11:30-11:40 공부'])
  assert.deepEqual(blocks[0], { id: 'planner-2026-08-14-1050', text: '코딩', date: '2026-08-14', start: '10:50', end: '11:10', done: true, color: '#BBC9E2' })
})

test('메모는 그 시간과 가장 많이 겹치는 블록에, 같으면 더 긴 블록에 붙인다', () => {
  const actual = { '08:00': 'meal', '08:10': 'meal', '08:20': 'meal' }
  for (const m of ['08:30', '08:40', '08:50', '09:00', '09:10']) actual[m] = 'coding'
  const blocks = plannerToBlocks({ '2026-08-19': { actual, memos: { '08': '최적화', '09': ' 배포 ' } } })
  assert.deepEqual(brief(blocks), ['08:00-08:30 식사', '08:30-09:20 코딩 · 최적화 · 배포'])
})

test('겹치는 블록이 없는 메모는 1시간짜리 블록이 된다 (빈 메모는 버린다)', () => {
  const blocks = plannerToBlocks({ '2026-08-20': { actual: {}, memos: { '13': '뒹굴', '14': '  ' } }, '2026-08-21': { actual: {} } })
  assert.deepEqual(blocks, [{ id: 'planner-2026-08-20-1300-memo', text: '뒹굴', date: '2026-08-20', start: '13:00', end: '14:00', done: true }])
})

test('칠한 칸을 같은 활동이 이어진 구간으로 묶는다', () => {
  const actual = { '09:10': 'coding', '09:00': 'coding', '09:20': 'study', '10:00': 'study', [cellKey(1430)]: 'meal' }
  assert.deepEqual(activityRuns(actual), [
    { act: 'coding', start: 540, end: 560 }, { act: 'study', start: 560, end: 570 },
    { act: 'study', start: 600, end: 610 }, { act: 'meal', start: 1430, end: 1440 },
  ])
  assert.deepEqual(activityRuns({}), [])
})
