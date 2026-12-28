import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

test('보기 전용 재조회가 실패하면 마지막 성공본을 유지하고 경고한 뒤 자동 재시도한다', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let change, cleanup, value
  globalThis.window = { api: { viewFolder: 'view', onDataChanged: cb => { change = cb } } }
  globalThis.capture = (kind, v) => { if (kind === 'value') value = v; else cleanup = v }
  const react = 'data:text/javascript,' + encodeURIComponent(`
    export const useState = initial => [initial, v => capture('value', v)]
    export const useRef = current => ({ current })
    export const useSyncExternalStore = (_, read) => read()
    export const useEffect = callback => capture('cleanup', callback())
  `)
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      return specifier === 'react' ? { shortCircuit: true, url: react } : next(specifier, context)
    },
  })
  t.after(() => { cleanup?.(); hooks.deregister(); delete globalThis.capture; delete globalThis.window })
  const { useRecords, useLoadFailed } = await import('../src/renderer/src/hooks/useRecords.ts')
  let calls = 0
  const late = Promise.withResolvers()
  const load = async () => {
    calls++
    if (calls === 2) throw Error('offline')
    if (calls === 4) return late.promise
    return [calls]
  }
  const settle = () => new Promise(resolve => setImmediate(resolve))
  const [, save] = useRecords(load, assert.fail)
  await settle()
  assert.deepEqual(value, [1])
  assert.equal(save([]), false)
  change('records')
  await settle()
  assert.equal(useLoadFailed(), true)
  assert.deepEqual(value, [1])
  t.mock.timers.tick(2000)
  await settle()
  assert.equal(useLoadFailed(), false)
  assert.deepEqual(value, [3])
  change('records')
  change('records')
  await settle()
  late.resolve([4])
  await settle()
  assert.deepEqual(value, [5])
})
