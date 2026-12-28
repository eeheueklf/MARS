import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { recoverBatch, replaceRecords, RECORD_FILES } from '../src/main/recordBatch.ts'
import { loadSettings } from '../src/main/settingsFile.ts'
import { flushPendingWritesSync, pendingData, scheduleWrite, stuckWrites } from '../src/main/jsonFile.ts'

function setup(t) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'mars-batch-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const file = n => join(dir, n)
  const put = (n, v) => fs.writeFileSync(file(n), JSON.stringify(v))
  const read = n => JSON.parse(fs.readFileSync(file(n), 'utf8'))
  const folder = n => fs.mkdirSync(file(n), { recursive: true })
  return { dir, file, put, read, folder }
}

function failOnce(t, method, match) {
  const original = fs[method]
  const mock = t.mock.method(fs, method, (...args) => {
    if (match(...args)) {
      mock.mock.restore()
      throw Object.assign(Error('locked'), { code: 'EBUSY' })
    }
    return original(...args)
  })
}

test('동기 저장 실패는 즉시 알리고 최신 값을 보존하며 복원을 막는다', t => {
  const { dir, file, put, read } = setup(t)
  const path = file('todos.json')
  put('todos.json', ['original'])
  scheduleWrite(path, ['latest'])
  failOnce(t, 'renameSync', (_, dst) => dst === path)
  assert.throws(() => replaceRecords(dir, { 'todos.json': ['restored'] }), /unsaved/)
  assert.deepEqual(stuckWrites(), [path])
  assert.deepEqual(pendingData(path).data, ['latest'])
  assert.deepEqual(read('todos.json'), ['original'])
  assert.deepEqual(flushPendingWritesSync(), [])
  assert.deepEqual(stuckWrites(), [])
  assert.deepEqual(read('todos.json'), ['latest'])
})

test('복원 전 시작된 비동기 쓰기가 늦게 끝나도 새 기록을 덮지 않는다', async t => {
  const { dir, file, read } = setup(t)
  const path = file('todos.json')
  const opened = Promise.withResolvers()
  const resume = Promise.withResolvers()
  const discarded = Promise.withResolvers()
  const { open, unlink } = fs.promises
  t.mock.method(fs.promises, 'open', async (...args) => {
    const handle = await open(...args)
    opened.resolve()
    await resume.promise
    return handle
  })
  t.mock.method(fs.promises, 'unlink', async tmp => {
    await unlink(tmp)
    discarded.resolve()
  })
  scheduleWrite(path, ['pending'])
  await opened.promise
  try {
    replaceRecords(dir, { 'todos.json': ['restored'] })
    assert.equal(pendingData(path), undefined)
  } finally { resume.resolve() }
  await discarded.promise
  assert.deepEqual(read('todos.json'), ['restored'])
})

test('여섯 파일 중 마지막 교체 실패 — 없던 파일도 원래대로, 재시도하면 전체 적용', t => {
  const { dir, file, put, read } = setup(t)
  const records = Object.fromEntries(RECORD_FILES.map(n => [n, ['new']]))
  for (const n of RECORD_FILES) if (n !== 'notes.json') put(n, ['old'])
  failOnce(t, 'renameSync', (_, dst) => dst === file('board.json'))
  assert.throws(() => replaceRecords(dir, records), /locked/)
  for (const n of RECORD_FILES) {
    if (n === 'notes.json') assert.equal(fs.existsSync(file(n)), false)
    else assert.deepEqual(read(n), ['old'])
  }
  assert.equal(replaceRecords(dir, records), true)
  for (const n of RECORD_FILES) assert.deepEqual(read(n), ['new'])
})

test('앱이 복원 중 꺼졌으면 원복하고 이미 확정한 작업은 정리만 한다', t => {
  const { dir, folder, put, read, file } = setup(t)
  folder('.mars-pending/old')
  folder('.mars-pending/absent')
  put('.mars-pending/old/wiki.json', ['old'])
  put('.mars-pending/absent/todos.json', '')
  put('wiki.json', ['new'])
  put('todos.json', ['new'])
  recoverBatch(dir)
  recoverBatch(dir)
  assert.deepEqual(read('wiki.json'), ['old'])
  assert.equal(fs.existsSync(file('todos.json')), false)
  folder('.mars-committed/old')
  put('.mars-committed/old/wiki.json', ['older'])
  recoverBatch(dir)
  assert.deepEqual(read('wiki.json'), ['old'])
  assert.equal(fs.existsSync(file('.mars-committed')), false)
})

test('초기화 중 사진 폴더가 잠기면 백업·할 일·기존 설정 모두 보존한다', t => {
  const { dir, folder, put, read, file } = setup(t)
  folder('backups')
  folder('photos')
  const names = [...RECORD_FILES, 'claude-usage.json', 'claude-activity.json', 'planner.json', 'backups/test', 'photos/test']
  for (const n of [...names, 'settings.json', 'window-state.json']) put(n, [n])
  failOnce(t, 'renameSync', src => src === file('photos'))
  assert.throws(() => replaceRecords(dir, null), /locked/)
  for (const n of names) assert.deepEqual(read(n), [n])
  assert.equal(replaceRecords(dir, null), true)
  assert.deepEqual(fs.readdirSync(dir).sort(), ['settings.json', 'window-state.json'])
})

test('초기화 확정 뒤 정리 실패는 따로 알리고 다음 실행에서 삭제를 마친다', t => {
  const { dir, file, put } = setup(t)
  put('todos.json', ['private'])
  failOnce(t, 'rmSync', src => src === file('.mars-committed'))
  assert.equal(replaceRecords(dir, null), false)
  assert.equal(fs.existsSync(file('todos.json')), false)
  recoverBatch(dir)
  assert.deepEqual(fs.readdirSync(dir), [])
})

test('설정 잠금·손상·알 수 없는 버전에서는 기본값을 덮어쓰지 않는다', t => {
  const { dir, file, put, read } = setup(t)
  const settings = { version: 1, usageEnabled: false, viewFolder: 'shared' }
  put('settings.json', settings)
  failOnce(t, 'readFileSync', path => path === file('settings.json'))
  assert.throws(() => loadSettings(dir), /locked/)
  assert.deepEqual(read('settings.json'), settings)
  assert.equal(loadSettings(dir).usageEnabled, false)
  assert.equal(loadSettings(dir).viewFolder, 'shared')
  put('settings.json', { version: 99 })
  assert.throws(() => loadSettings(dir))
  assert.equal(read('settings.json').version, 99)
  fs.writeFileSync(file('settings.json'), '{')
  assert.throws(() => loadSettings(dir))
  assert.equal(fs.readFileSync(file('settings.json'), 'utf8'), '{')
})

test('설정 이동 실패 시 이전 파일을 유지하고 성공한 뒤에만 지운다', t => {
  const { dir, file, put, read } = setup(t)
  put('view.json', { folder: 'shared' })
  failOnce(t, 'renameSync', (_, dst) => dst === file('settings.json'))
  assert.throws(() => loadSettings(dir), /migration/)
  assert.equal(read('view.json').folder, 'shared')
  assert.equal(loadSettings(dir).viewFolder, 'shared')
  assert.equal(fs.existsSync(file('view.json')), false)
})

test('선택 기능만 잠긴 경우 이전 보기 설정을 적용하고 잠금 해제 뒤 설정 이전을 마친다', t => {
  const { dir, file, put } = setup(t)
  put('view.json', { folder: 'shared' })
  put('claude-activity.json', { enabled: true, days: 14 })
  failOnce(t, 'readFileSync', path => path === file('claude-activity.json'))
  assert.equal(loadSettings(dir).viewFolder, 'shared')
  assert.ok(fs.existsSync(file('view.json')))
  assert.ok(!fs.existsSync(file('settings.json')))
  const next = loadSettings(dir)
  assert.equal(next.viewFolder, 'shared')
  assert.equal(next.activityEnabled, true)
  assert.equal(next.activityDays, 14)
})
