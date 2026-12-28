// 기록 백업 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { listBackups, makeBackup, readBackup } from '../src/main/backup.ts'

const FILES = ['todos.json', 'notes.json']
const setup = t => {
  const from = fs.mkdtempSync(join(os.tmpdir(), 'mars-backup-'))
  t.after(() => fs.rmSync(from, { recursive: true, force: true }))
  return { from, dir: join(from, 'backups'), put: (file, data) => fs.writeFileSync(join(from, file), typeof data === 'string' ? data : JSON.stringify(data)) }
}

test('하루에 하나만 만들고, 그날 처음 것을 남긴다', t => {
  const { from, dir, put } = setup(t)
  assert.deepEqual(listBackups(dir), [])
  put('todos.json', [{ id: 'a' }])
  assert.equal(makeBackup(FILES, from, dir, '2026-12-24'), true)
  put('todos.json', [])
  assert.equal(makeBackup(FILES, from, dir, '2026-12-24'), false)
  // 없던 파일(notes)은 빠진다 — 되돌릴 때 지금 것을 비우지 않는다
  assert.deepEqual(readBackup(FILES, dir, '2026-12-24'), { 'todos.json': [{ id: 'a' }] })
})

test('기록이 비었으면 만들지 않고, 깨진 파일은 빼고, 못 읽는 파일이 있으면 던진다', t => {
  const { from, dir, put } = setup(t)
  put('todos.json', [])
  assert.equal(makeBackup(FILES, from, dir, '2026-12-24'), false)
  put('todos.json', [{ id: 'a' }])
  put('notes.json', '[{"id"')
  assert.equal(makeBackup(FILES, from, dir, '2026-12-25'), true)
  assert.deepEqual(Object.keys(readBackup(FILES, dir, '2026-12-25')), ['todos.json'])
  fs.rmSync(join(from, 'notes.json'))
  fs.mkdirSync(join(from, 'notes.json'))
  assert.throws(() => makeBackup(FILES, from, dir, '2026-12-26'))
  assert.deepEqual(listBackups(dir), ['2026-12-25'])
})

test('선택한 백업 또는 복원 직전 기록이 손상되면 일부만 복원하지 않는다', t => {
  const { from, dir, put } = setup(t)
  put('todos.json', [{ id: 'a' }])
  put('notes.json', [])
  makeBackup(FILES, from, dir, '2026-12-24')
  put('backups/2026-12-24/notes.json', '[')
  assert.throws(() => readBackup(FILES, dir, '2026-12-24'), /invalid notes/)
  put('notes.json', {})
  assert.throws(() => makeBackup(FILES, from, dir, '2026-12-25_000000'), /invalid notes/)
  assert.deepEqual(listBackups(dir), ['2026-12-24'])
})

test('날마다 만든 것은 7개, 되돌리기 전에 만든 것은 5개만 남긴다', t => {
  const { from, dir, put } = setup(t)
  put('todos.json', [{ id: 'a' }])
  for (let i = 1; i <= 7; i++) makeBackup(FILES, from, dir, `2026-12-01_00000${i}`)
  for (let i = 1; i <= 20; i++) makeBackup(FILES, from, dir, `2026-12-${String(i).padStart(2, '0')}`)
  const names = listBackups(dir)
  assert.equal(names[0], '2026-12-20')
  assert.equal(names.filter(n => n.length === 10).length, 7)
  assert.equal(names.filter(n => n.length > 10).length, 5)
})

test('백업이 아닌 이름은 읽지 않는다', t => {
  const { dir, from } = setup(t)
  fs.mkdirSync(join(dir, 'x'), { recursive: true })
  assert.equal(readBackup(FILES, dir, '../'), null)
  assert.equal(readBackup(FILES, dir, 'x'), null)
  assert.ok(from)
})
