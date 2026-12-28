import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { firstStart, valueOf, setWeekMark, firstDay } from '../src/renderer/src/calendar/roadmap.ts'
import { setWeekStartDay } from '../src/renderer/src/utils/date.ts'
import { editorBuffer, beforeUnload, flushEditors } from '../src/renderer/src/utils/editorSave.ts'

// 단일 렌더에서 저장 콜백을 연달아 호출한다. React의 상태 갱신 대신 저장된 배열을 검사한다.
const react = 'data:text/javascript,' + encodeURIComponent(`
  export const useState = v => [v, () => {}]
  export const useMemo = f => f()
  export const useRef = current => ({ current })
  export const useEffect = f => f()
  export const useSyncExternalStore = () => {}
`)
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'react' ? { shortCircuit: true, url: react } : next(specifier, ctx)
  },
})
globalThis.window = { api: {} }
const { useRoadmap } = await import('../src/renderer/src/hooks/useRoadmap.ts')
const { useTodos } = await import('../src/renderer/src/hooks/useTodos.ts')
const { useWiki } = await import('../src/renderer/src/hooks/useWiki.ts')
hooks.deregister()

const a = { id: 'a', name: 'A', plan: { kind: 'sum', per: 5, until: '2026-12' },
  log: [{ date: '2026-01-10', value: 3 }, { date: '2026-01-11', value: 4 }] }
const b = { ...a, id: 'b', name: 'B' }
async function roadmap() {
  let saved = [{ id: '2026', start: '2026-01-04', goals: [a, b], notes: [{ date: '2026-01-11', helped: 'test' }] }]
  window.api = { loadRoadmap: async () => saved, saveRoadmap: data => { saved = data }, loadBoard: async () => [] }
  let change
  const state = useRoadmap(c => { change = c })
  await Promise.resolve()
  return { state, current: () => saved[0], undo: () => change.restore() }
}

test('주 시작 요일을 바꿔도 기존 실적과 점검 날짜는 그대로이고 새해에만 새 기준을 쓴다', async t => {
  setWeekStartDay(1)
  t.after(() => setWeekStartDay(0))
  const { state, current } = await roadmap()
  assert.equal(firstStart(2026), '2026-01-05')
  state.update(2026, m => {
    assert.equal(m.start, '2026-01-04')
    assert.equal(valueOf(m.goals[0], m.start), 7)
    assert.equal(m.notes[0].date, firstDay(m.start, 2))
    return { ...m, goals: [setWeekMark(a, m.start, 2, '2026-01-11', 8), b] }
  })
  assert.equal(valueOf(current().goals[0], current().start), 11)
  assert.equal(state.mapOf(2027).start, '2027-01-04')
})

for (const action of ['removeGoal', 'changeGoal']) {
  test(`${action} 실행 취소는 이후 다른 목표에 기록한 실적을 유지한다`, async () => {
    const { state, current, undo } = await roadmap()
    state[action](2026, { ...b, name: 'updated' })
    const updated = setWeekMark(a, current().start, 1, '2026-01-10', 88)
    state.saveGoal(2026, updated)
    undo()
    assert.deepEqual(current().goals, [updated, b])
  })
}

test('목표와 일정을 함께 고치거나 일정만 바꿔도 실행 취소가 연동된다', async () => {
  const { state, current, undo } = await roadmap()
  let restored = 0
  for (const next of [{ ...b, name: 'updated' }, b]) {
    state.changeGoal(2026, next, () => { restored++ })
    undo()
    assert.deepEqual(current().goals, [a, b])
  }
  assert.equal(restored, 2)
})

test('할 일 로드 전이나 저장 실패 시 제안 확정 거절, 성공 후 수정에도 블록 유지', async () => {
  let writes = 0, accept = false, saved
  window.api = {
    loadTodos: async () => [{ id: 'old' }],
    saveTodos: data => { saved = data },
    acceptActivityProposal: () => { writes++; return accept },
  }
  const state = useTodos()
  const add = () => state.addDoneBlock('p', { text: 'work', date: '2026-01-01', start: '10:00', end: '11:00', work: [] })
  assert.equal(add(), null)
  assert.equal(writes, 0)
  await Promise.resolve()
  assert.equal(add(), null)
  accept = true
  const id = add()
  assert.ok(id)
  assert.equal(writes, 2)
  assert.equal(saved, undefined)
  state.toggleTodo('old')
  assert.deepEqual(saved.map(t => t.id), ['old', id])
})

test('일기와 노트의 마지막 입력을 디스크 반영 전에 전송하며 저장 실패 시 종료를 막는다', () => {
  const calls = []
  window.api = { flushRecords: () => { calls.push('disk'); return false } }
  const journal = editorBuffer(), wiki = editorBuffer()
  const write = name => () => { calls.push(name); return true }
  journal.schedule(write('stale'), 600, assert.fail)
  journal.schedule(write('journal'), 600, assert.fail)
  wiki.schedule(write('wiki'), 800, assert.fail)
  beforeUnload({ preventDefault: () => calls.push('blocked') })
  assert.deepEqual(calls, ['journal', 'wiki', 'disk', 'blocked'])
  window.api.flushRecords = () => true
  assert.ok(flushEditors())
  assert.equal(calls.length, 4)
})

for (const target of ['doc', 'folder']) {
  test(target + ' 삭제 직후 실행 취소하면 입력 지연 중이던 노트까지 복구한다', async () => {
    let nodes = [{ id: 'folder', parentId: null }, { id: 'doc', parentId: 'folder', content: 'old' }]
    window.api = { loadWiki: async () => nodes, saveWiki: value => { nodes = value }, flushRecords: () => true }
    const wiki = useWiki()
    await Promise.resolve()
    editorBuffer().schedule(() => wiki.updateContent('doc', 'latest'), 800, assert.fail)
    const undo = wiki.removeNode(target)
    assert.ok(!nodes.some(n => n.id === 'doc'))
    undo.restore()
    assert.equal(nodes[1].content, 'latest')
  })
}
