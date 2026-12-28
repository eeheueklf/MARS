// 실제 저장소 코드를 임시 appData 에서 실행한다. 개인 프로필은 열지 않는다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerHooks } from 'node:module'

const root = fs.mkdtempSync(join(tmpdir(), 'mars-storage-'))
test.after(() => fs.rmSync(root, { recursive: true, force: true }))
const stub = 'data:text/javascript,' + encodeURIComponent(`export const app = { getPath: () => ${JSON.stringify(root)} }`)
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return specifier === 'electron' ? { shortCircuit: true, url: stub } : next(specifier, context)
  },
})
const { backups, dataDir, storage, startBackups, flushPendingWritesSync, setViewFolder, getSettings, saveSettings } = await import('../src/main/storage.ts')
hooks.deregister()
assert.equal(dataDir, join(root, 'mars-widget', 'data'))
const file = name => join(dataDir, name)
const read = name => JSON.parse(fs.readFileSync(file(name), 'utf8'))

test('설정 저장 실패 시 보기 전용 전환과 기록 교체를 중단하고 기존 설정을 유지한다', () => {
  const lock = file('settings.json.sync.tmp')
  fs.mkdirSync(lock)
  try {
    assert.throws(() => setViewFolder('shared'), /restart blocked/)
    assert.equal(getSettings().viewFolder, null)
    assert.deepEqual(flushPendingWritesSync(), [])
    assert.equal(read('settings.json').viewFolder, null)
    saveSettings({ ...getSettings(), language: 'ko' })
    assert.throws(() => backups.restore({ 'todos.json': ['old'] }), /unsaved/)
    assert.throws(() => storage.clearAllRecords(), /unsaved/)
    assert.equal(fs.existsSync(file('todos.json')), false)
  } finally {
    fs.rmdirSync(lock)
    flushPendingWritesSync()
  }
  assert.equal(read('settings.json').language, 'ko')
})

test('복원 직전 최신 기록을 백업하고 원래 없던 기록도 다시 비울 수 있다', () => {
  storage.saveTodos([{ id: 'new' }])
  backups.restore({ 'todos.json': [{ id: 'old' }], 'wiki.json': [{ id: 'restored' }] })
  assert.deepEqual(read('todos.json'), [{ id: 'old' }])
  assert.deepEqual(storage.loadTodos(), read('todos.json'))
  const snapshot = backups.read(backups.list()[0])
  assert.deepEqual(snapshot['todos.json'], [{ id: 'new' }])
  assert.deepEqual(snapshot['wiki.json'], [])
})

test('복원 직전 백업 생성에 실패하면 이전 값이 그대로 남는다', t => {
  storage.saveTodos(['latest'])
  const write = fs.writeFileSync
  t.mock.method(fs, 'writeFileSync', (path, ...args) => {
    if (path.startsWith(file('backups'))) throw Error('disk full')
    return write(path, ...args)
  })
  // 앞선 복원 직후 같은 초의 이름과 겹치지 않도록 시각을 고정한다.
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2020, 0, 2) })
  assert.throws(() => backups.restore({ 'todos.json': ['old'] }), /disk full/)
  assert.deepEqual(read('todos.json'), ['latest'])
  assert.ok(!backups.list().includes('2020-01-02_000000'))
})

test('원복까지 차단되면 읽기와 쓰기를 보류하고 잠금이 풀리면 새 편집까지 저장한다', t => {
  storage.saveTodos(['before'])
  storage.saveClaudeActivity({ handled: {} })
  const rename = fs.renameSync
  const mock = t.mock.method(fs, 'renameSync', (src, dst) => {
    if (src === file('.mars-pending/new/claude-activity.json') ||
        src === file('.mars-pending/old/todos.json')) throw Error('locked')
    return rename(src, dst)
  })
  assert.throws(() => storage.acceptProposal({ id: 'block' }, { b: 'accepted' }), /locked/)
  assert.throws(() => storage.loadTodos(), /locked/)
  storage.saveTodos(['later'])
  assert.deepEqual(flushPendingWritesSync(), [file('todos.json')])
  mock.mock.restore()
  assert.deepEqual(flushPendingWritesSync(), [])
  assert.deepEqual(read('todos.json'), ['later'])
  assert.deepEqual(storage.loadClaudeActivity(), { handled: {} })
  assert.equal(fs.existsSync(file('.mars-pending')), false)
})

test('백업 목록이나 판을 조회하지 못할 때 오래된 사진도 지우지 않는다', t => {
  const photo = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.webp'
  const dir = file('backups')
  const snapshot = join(dir, '2025-01-01')
  fs.mkdirSync(snapshot, { recursive: true })
  const board = join(snapshot, 'board.json')
  storage.savePhoto(photo, new Uint8Array([1]))
  fs.utimesSync(file('photos/' + photo), new Date(0), new Date(0))
  storage.saveBoard([])
  flushPendingWritesSync()
  fs.writeFileSync(board, JSON.stringify([{ photo }]))
  t.mock.method(globalThis, 'setInterval', () => 0)
  for (const [method, path] of [['readdirSync', dir], ['statSync', board]]) {
    const orig = fs[method]
    const mock = t.mock.method(fs, method, (p, ...args) => {
      if (p === path) throw Object.assign(Error('locked'), { code: 'EACCES' })
      return orig(p, ...args)
    })
    startBackups()
    mock.mock.restore()
    assert.ok(storage.loadPhoto(photo))
  }
  startBackups()
  assert.ok(storage.loadPhoto(photo))
  fs.writeFileSync(board, '[]')
  startBackups()
  assert.equal(storage.loadPhoto(photo), null)
})

test('제안 처리 기록 저장 실패 시 블록도 취소하고 재시도하면 둘 다 저장한다', t => {
  storage.saveTodos([{ id: 'previous' }])
  storage.saveClaudeActivity({ handled: { a: 'dismissed' } })
  const block = { id: 'new', done: true }
  const handled = { a: 'dismissed', b: 'accepted' }
  const rename = fs.renameSync
  const mock = t.mock.method(fs, 'renameSync', (from, to) => {
    if (from === file('.mars-pending/new/claude-activity.json')) throw Error('locked')
    return rename(from, to)
  })
  assert.throws(() => storage.acceptProposal(block, handled), /locked/)
  mock.mock.restore()
  assert.deepEqual(storage.loadTodos(), [{ id: 'previous' }])
  assert.deepEqual(storage.loadClaudeActivity(), { handled: { a: 'dismissed' } })
  storage.acceptProposal(block, handled)
  assert.deepEqual(read('todos.json'), [{ id: 'previous' }, block])
  assert.deepEqual(read('claude-activity.json'), { handled })
})
