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

test('창 바탕·창 버튼 색은 theme.css 의 --c-sidebar·--c-text 와 같다', () => {
  assert.ok(darkAt > 0)
  const [dark, light] = windowColors   // theme.ts 는 어두운 쪽을 먼저 적는다
  assert.deepEqual(light, { bg: cssVar(css.slice(0, darkAt), '--c-sidebar'), symbol: cssVar(css.slice(0, darkAt), '--c-text') })
  assert.deepEqual(dark, { bg: cssVar(css.slice(darkAt), '--c-sidebar'), symbol: cssVar(css.slice(darkAt), '--c-text') })
})

// 글자 대비 (WCAG AA — 일반 글자 4.5:1). 글자가 놓이는 판은 바탕·사이드바·선택된 탭의 회색
const luminance = hex => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('글자 색은 두 테마의 모든 판 위에서 4.5:1 이상이다', () => {
  for (const [theme, block] of [['밝은', css.slice(0, darkAt)], ['어두운', css.slice(darkAt)]]) {
    for (const text of ['--c-text', '--c-text-2', '--c-muted', '--c-red']) {
      for (const surface of ['--c-bg', '--c-sidebar', '--c-active']) {
        const ratio = contrast(cssVar(block, text), cssVar(block, surface))
        assert.ok(ratio >= 4.5, `${theme} 테마 ${text} / ${surface} = ${ratio.toFixed(2)}`)
      }
    }
  }
})

test('강조 바탕 위의 흰 글자는 4.5:1 이상이다', () => {
  const fill = cssVar(css.slice(0, darkAt), '--c-accent-fill')
  assert.equal(cssVar(css.slice(darkAt), '--c-accent-fill'), undefined)  // 두 테마가 같은 색을 쓴다
  assert.ok(contrast('#ffffff', fill) >= 4.5)
})

test('--c-faint 는 글자 색으로 쓰지 않는다', () => {
  for (const file of ['App.css', 'calendar/CalendarApp.css']) {
    assert.doesNotMatch(read(`../src/renderer/src/${file}`), /(^|[\s;{])color:\s*var\(--c-faint\)/m, file)
  }
})
