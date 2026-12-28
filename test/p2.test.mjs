import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { visibleRepeats, plusDays } from '../src/shared/repeat.ts'
import { scanClaudeUsage, mergeUsage } from '../src/main/claudeUsage.ts'
import { watchFolder } from '../src/main/watchFolder.ts'
import { preparePhotos, encodePhoto, photoCache } from '../src/renderer/src/calendar/photoWork.ts'

test('반복 일정 100개는 주간 보기에서 8일, 이틀 보기에서 3일까지만 펼친다', () => {
  const records = Array.from({ length: 100 }, (_, i) => ({ id: String(i), date: '2026-01-01', every: 'day' }))
  const days = Array.from({ length: 7 }, (_, i) => plusDays('2026-12-28', i))
  const week = visibleRepeats(records, days, '2026')
  assert.equal(week.length, 800)
  assert.equal(week[0].date, '2026-12-27')
  assert.equal(week.at(-1).date, '2027-01-03')
  assert.equal(visibleRepeats(records, days.slice(0, 2), '2026').length, 300)
  assert.equal(visibleRepeats(records, [], '2026').length, 36500)
  const span = { ...records[0], endDate: '2026-01-05', until: '2026-12-24' }
  assert.equal(visibleRepeats([span], days, '2026').at(-1).date, '2026-12-24')
})

test('사진 40장의 동시 변환을 제한하고 실패한 장만 건너뛴다', async () => {
  let active = 0, peak = 0
  const results = await preparePhotos(Array.from({ length: 40 }, (_, i) => i), async i => {
    peak = Math.max(peak, ++active)
    await new Promise(resolve => setImmediate(resolve))
    active--
    if (i === 3) throw Error('unreadable')
    return i
  }, () => true)
  assert.equal(peak, 2)
  assert.equal(results.length, 39)
  assert.equal(results[3], 4)
})

test('연도나 화면이 바뀌면 남은 사진은 변환하지 않고 등록할 결과도 내지 않는다', async () => {
  let current = true, started = 0
  const result = preparePhotos([1, 2, 3, 4], async value => { started++; return value }, () => current)
  current = false
  assert.equal(await result, null)
  assert.equal(started, 2)
})

test('사진 캐시는 용량을 넘으면 최근 사용하지 않은 것부터 버린다', () => {
  const cache = photoCache(4)
  cache.set('a', 'aa')
  cache.set('b', 'bb')
  assert.equal(cache.get('a'), 'aa')
  cache.set('c', 'cc')
  assert.equal(cache.get('b'), undefined)
  assert.equal(cache.get('a'), 'aa')
  cache.set('big', '12345')
  assert.equal(cache.get('big'), undefined)
})

test('사진 축소 중 오류가 나도 비트맵을 해제한다', async t => {
  let closed = false
  globalThis.createImageBitmap = async () => ({ width: 4000, height: 3000, close() { closed = true } })
  const canvas = { getContext() { throw Error('no canvas') } }
  globalThis.document = { createElement: () => canvas }
  t.after(() => { delete globalThis.document; delete globalThis.createImageBitmap })
  await assert.rejects(encodePhoto({}), /no canvas/)
  assert.ok(closed)
  assert.equal(canvas.width, 0)
  assert.equal(canvas.height, 0)
})

test('과거 날짜에 뒤늦게 복원한 파일은 수정 시각이 오래돼도 합산하고 중복 응답은 제외한다', async t => {
  const root = fs.mkdtempSync(join(tmpdir(), 'mars-usage-'))
  const old = process.env.CLAUDE_CONFIG_DIR
  process.env.CLAUDE_CONFIG_DIR = root
  t.after(() => {
    if (old == null) delete process.env.CLAUDE_CONFIG_DIR
    else process.env.CLAUDE_CONFIG_DIR = old
    fs.rmSync(root, { recursive: true, force: true })
  })
  const dir = join(root, 'projects', 'test')
  fs.mkdirSync(dir, { recursive: true })
  const put = (file, id, day, output_tokens) => {
    const path = join(dir, file + '.jsonl')
    fs.writeFileSync(path, JSON.stringify({ type: 'assistant', timestamp: day + 'T12:00:00', message: { id, usage: { output_tokens } } }))
    fs.utimesSync(path, new Date(day), new Date(day))
  }
  const day = '2025-01-01'
  put('one', 'a', day, 100)
  put('recent', 'b', '2026-01-01', 30)
  const first = (await scanClaudeUsage({})).usage
  assert.equal(first[day].output, 100)
  put('extra', 'c', day, 20)
  put('copy', 'a', day, 100)
  const second = mergeUsage(first, (await scanClaudeUsage(first)).usage)
  assert.equal(second[day].output, 120)
  assert.equal(second[day].messages, 2)
  fs.unlinkSync(join(dir, 'extra.jsonl'))
  assert.equal(mergeUsage(second, (await scanClaudeUsage(second)).usage)[day].output, 120)
})

test('폴더 감시 오류·종료·폴더 교체 후 다시 연결하고 해제하면 종료한다', t => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
  let inode = 1, changes = 0
  const watchers = []
  t.mock.method(fs, 'statSync', () => ({ ino: inode }))
  t.mock.method(fs, 'watch', () => {
    const watcher = new EventEmitter()
    watcher.close = () => watcher.emit('close')
    watchers.push(watcher)
    return watcher
  })
  const stop = watchFolder('view', () => changes++)
  watchers[0].emit('error', Error('offline'))
  t.mock.timers.tick(5000)
  watchers[1].emit('close')
  t.mock.timers.tick(5000)
  inode++
  t.mock.timers.tick(5000)
  t.mock.timers.tick(301)
  assert.equal(watchers.length, 4)
  assert.ok(changes >= 3)
  stop()
  t.mock.timers.tick(10000)
  assert.equal(watchers.length, 4)
})
