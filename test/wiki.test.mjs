// 노트 목록 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recentDocs } from '../src/renderer/src/utils/wiki.ts'

const node = (id, updatedAt, type = 'doc') => ({ id, type, parentId: null, title: id, order: 0, createdAt: '2026-12-01T00:00:00.000Z', updatedAt })

test('최근 노트 — 폴더는 빼고 최근에 고친 것부터, 받은 목록은 그대로', () => {
  const all = [
    node('old', '2026-12-02T00:00:00.000Z'),
    node('folder', '2026-12-09T00:00:00.000Z', 'folder'),
    node('new', '2026-12-08T00:00:00.000Z'),
    node('mid', '2026-12-05T00:00:00.000Z'),
  ]
  assert.deepEqual(recentDocs(all, 2).map(n => n.id), ['new', 'mid'])
  assert.deepEqual(recentDocs(all, 9).map(n => n.id), ['new', 'mid', 'old'])
  assert.deepEqual(all.map(n => n.id), ['old', 'folder', 'new', 'mid'])
  assert.deepEqual(recentDocs([], 3), [])
})
