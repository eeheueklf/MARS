// 창 색(main/theme.ts)이 화면 색(theme.css)과 같은지 시험 — `npm test`
// 창 바탕·창 버튼은 렌더러가 뜨기 전에 메인이 칠하므로 값이 두 곳에 적혀 있다
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
const css = read('../src/renderer/src/theme.css')
const main = read('../src/main/theme.ts')

const darkAt = css.indexOf('@media (prefers-color-scheme: dark)')
const cssVar = (block, name) => block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1]
const windowColors = [...main.matchAll(/\{ bg: '(#[0-9a-fA-F]{6})', symbol: '(#[0-9a-fA-F]{6})' \}/g)]
  .map(([, bg, symbol]) => ({ bg, symbol }))

test('창 바탕·창 버튼 색은 theme.css 의 --c-bg·--c-text 와 같다', () => {
  assert.ok(darkAt > 0)
  const [dark, light] = windowColors   // theme.ts 는 어두운 쪽을 먼저 적는다
  assert.deepEqual(light, { bg: cssVar(css.slice(0, darkAt), '--c-bg'), symbol: cssVar(css.slice(0, darkAt), '--c-text') })
  assert.deepEqual(dark, { bg: cssVar(css.slice(darkAt), '--c-bg'), symbol: cssVar(css.slice(darkAt), '--c-text') })
})
