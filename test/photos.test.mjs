// 로드맵 사진 파일 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { prunePhotos, readPhoto, savePhoto } from '../src/main/photos.ts'

const name = n => `${String(n).repeat(8)}-0000-4000-8000-000000000000.webp`
const LATER = Date.now() + 2 * 24 * 60 * 60_000
const setup = t => {
  const root = fs.mkdtempSync(join(os.tmpdir(), 'mars-photos-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  return { root, dir: join(root, 'photos'), record: (file, text) => { fs.writeFileSync(join(root, file), text); return join(root, file) } }
}

test('담은 사진을 그대로 읽고, 없는 사진은 null 이다', t => {
  const { dir } = setup(t)
  savePhoto(dir, name(1), new Uint8Array([1, 2, 3]))
  assert.equal(readPhoto(dir, name(1)), 'data:image/webp;base64,AQID')
  assert.equal(readPhoto(dir, name(2)), null)
  assert.deepEqual(fs.readdirSync(dir), [name(1)])
})

test('사진 이름이 아니면 쓰지도 읽지도 않는다', t => {
  const { root, dir, record } = setup(t)
  record('todos.json', '[]')
  for (const bad of ['../todos.json', 'a.webp', `../${name(1)}`, `${name(1)}/x`, undefined]) {
    assert.throws(() => savePhoto(dir, bad, new Uint8Array([1])))
    assert.equal(readPhoto(dir, bad), null)
  }
  assert.throws(() => savePhoto(dir, name(1), 'text'))
  assert.deepEqual(fs.readdirSync(root), ['todos.json'])
})

test('지금 판에도 백업에도 없는 사진만 지운다', t => {
  const { dir, record } = setup(t)
  for (const n of [1, 2, 3, 4]) savePhoto(dir, name(n), new Uint8Array([n]))
  const files = [
    record('board.json', JSON.stringify([{ photo: name(1) }])),
    record('backup.json', JSON.stringify([{ photo: name(2) }])),
    record('corrupt.json', `[{"photo":"${name(3)}","x`),
  ]
  prunePhotos(dir, files)
  assert.equal(fs.readdirSync(dir).length, 4)  // 하루가 안 된 것은 둔다
  prunePhotos(dir, files, LATER)
  assert.deepEqual(fs.readdirSync(dir).sort(), [name(1), name(2), name(3)])
})

test('기록을 하나라도 못 읽으면 아무것도 지우지 않는다', t => {
  const { root, dir, record } = setup(t)
  savePhoto(dir, name(1), new Uint8Array([1]))
  assert.throws(() => prunePhotos(dir, [record('board.json', '[]'), join(root, 'missing.json')], LATER))
  assert.deepEqual(fs.readdirSync(dir), [name(1)])
})
