// 기록 파일 읽기·쓰기 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { readJsonFile, setAsideCorrupt, writeJsonSync, scheduleWrite, pendingData, flushPendingWritesSync } from '../src/main/jsonFile.ts'

const dir = fs.mkdtempSync(join(os.tmpdir(), 'mars-jsonfile-'))
test.after(() => fs.rmSync(dir, { recursive: true, force: true }))
const file = name => join(dir, name)
const onDisk = path => JSON.parse(fs.readFileSync(path, 'utf-8'))

test('없는 파일과 깨진 파일을 구분한다', () => {
  assert.deepEqual(readJsonFile(file('none.json')), { state: 'missing' })

  fs.writeFileSync(file('ok.json'), '﻿[{"id":"a"}]')  // BOM 이 붙어도 읽는다
  assert.deepEqual(readJsonFile(file('ok.json')), { state: 'ok', value: [{ id: 'a' }] })

  fs.writeFileSync(file('cut.json'), '[{"id":"a"')         // 쓰다 만 파일
  assert.deepEqual(readJsonFile(file('cut.json')), { state: 'corrupt' })
  fs.writeFileSync(file('empty.json'), '')                  // 꺼지면서 비어 버린 파일
  assert.deepEqual(readJsonFile(file('empty.json')), { state: 'corrupt' })
})

test('없는 파일이 아닌 읽기 실패는 던진다 (빈 기록으로 보지 않는다)', () => {
  fs.mkdirSync(file('locked.json'))  // 폴더는 파일로 읽을 수 없다 — 잠긴 파일과 같은 종류의 실패
  assert.throws(() => readJsonFile(file('locked.json')))
})

test('깨진 파일은 지우지 않고 옆으로 치운다', () => {
  const path = file('todos.json')
  fs.writeFileSync(path, '[{"id":"a"')
  const backup = setAsideCorrupt(path, new Date(2026, 11, 10, 21, 30, 45))
  assert.equal(backup, file('todos.corrupt-20261210-213045.json'))
  assert.equal(fs.readFileSync(backup, 'utf-8'), '[{"id":"a"')
  assert.deepEqual(readJsonFile(path), { state: 'missing' })
})

test('모아서 쓰고, 다 쓸 때까지는 메모리의 값이 최신이다', async () => {
  const path = file('debounce.json')
  writeJsonSync(path, ['old'])
  scheduleWrite(path, ['a'])
  scheduleWrite(path, ['a', 'b'])
  assert.deepEqual(pendingData(path), { data: ['a', 'b'] })
  assert.deepEqual(onDisk(path), ['old'])  // 아직 안 썼다
  await sleep(400)
  assert.deepEqual(onDisk(path), ['a', 'b'])
  assert.equal(pendingData(path), undefined)
  assert.deepEqual(fs.readdirSync(dir).filter(n => n.endsWith('.tmp')), [])
})

test('쓰는 중에 온 새 값이 마지막에 남고, 그동안에도 최신 값을 돌려준다', async () => {
  const path = file('inflight.json')
  const big = Array.from({ length: 200_000 }, (_, i) => `item-${i}`)  // 쓰는 데 시간이 걸리게
  scheduleWrite(path, big)
  await sleep(155)                 // 타이머가 울려 쓰기 시작한 직후
  scheduleWrite(path, ['newer'])
  assert.deepEqual(pendingData(path), { data: ['newer'] })
  await sleep(600)
  assert.deepEqual(onDisk(path), ['newer'])
  assert.equal(pendingData(path), undefined)
})

test('종료할 때: 대기 중인 값도, 쓰는 중인 값도 디스크에 남는다', async () => {
  const waiting = file('flush-waiting.json')
  scheduleWrite(waiting, ['waiting'])

  const writing = file('flush-writing.json')
  const big = Array.from({ length: 200_000 }, (_, i) => `item-${i}`)
  scheduleWrite(writing, big)
  await sleep(155)                 // 쓰기 시작
  scheduleWrite(writing, ['latest'])  // 쓰는 중에 새 값

  flushPendingWritesSync()
  assert.deepEqual(onDisk(waiting), ['waiting'])
  assert.deepEqual(onDisk(writing), ['latest'])

  await sleep(500)                 // 끝나지 않았던 낡은 쓰기가 새 값을 덮지 않는다
  assert.deepEqual(onDisk(writing), ['latest'])
  assert.equal(pendingData(writing), undefined)
  assert.deepEqual(fs.readdirSync(dir).filter(n => n.endsWith('.tmp')), [])
})

test('거듭 못 쓰면 알리고, 써지면 다시 알린다', async () => {
  const { onWriteStuck } = await import('../src/main/jsonFile.ts')
  const seen = []
  onWriteStuck(paths => seen.push(paths.length))
  const path = file('stuck.json')
  fs.mkdirSync(join(path, 'x'), { recursive: true })  // 폴더가 자리를 막아 쓸 수 없다
  scheduleWrite(path, ['값'])
  await sleep(600)
  assert.deepEqual(seen, [])        // 한 번은 잠깐 잡힌 것일 수 있다
  await sleep(1000)
  assert.deepEqual(seen, [1])
  fs.rmSync(path, { recursive: true })
  await sleep(1200)
  assert.deepEqual(seen, [1, 0])
  assert.deepEqual(onDisk(path), ['값'])
})
