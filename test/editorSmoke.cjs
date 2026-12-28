// Windows에서 npm run build 후 node test/editorSmoke.cjs 로 실행한다.
// 실제 프로필 대신 임시 폴더에서, 숨겨 둔 창에 입력하고 즉시 F5와 종료를 보낸다.
const { app, dialog } = require('electron')
const fs = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { setTimeout: wait } = require('node:timers/promises')

if (!process.versions.electron) {
  // Chromium이 임시 프로필을 놓은 뒤 부모가 정리한다.
  const temp = fs.mkdtempSync(join(tmpdir(), 'mars-smoke-'))
  try {
    const env = { ...process.env, TMP: temp, TEMP: temp, TMPDIR: temp }
    delete env.ELECTRON_RUN_AS_NODE
    const result = require('node:child_process').spawnSync(require('electron'), [__filename], {
      env, windowsHide: true, encoding: 'utf8', timeout: 30000,
    })
    if (result.error) throw result.error
    if (result.status || !result.stdout.includes('OK failed save')) throw Error(result.stderr || 'editor smoke failed')
    console.log(result.stdout.trim())
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5 })
  }
  process.exit(0)
}

const root = fs.mkdtempSync(join(tmpdir(), 'mars-editor-'))
const data = join(root, 'mars-widget', 'data')
fs.mkdirSync(data, { recursive: true })
app.setPath('appData', root)
app.setPath('userData', root)
app.setPath('sessionData', root)
delete process.env.ELECTRON_RENDERER_URL
process.env.CLAUDE_CONFIG_DIR = join(root, 'claude')
const put = (file, value) => fs.writeFileSync(join(data, file), JSON.stringify(value))
const read = file => JSON.parse(fs.readFileSync(join(data, file), 'utf8'))
put('settings.json', { version: 1, language: 'en', usageEnabled: false, activityEnabled: false, remindMinutes: 0 })
// 선택 기능의 파일 접근이 실패해도 주 화면과 정상 일정은 열려야 한다.
fs.mkdirSync(join(data, 'claude-activity.json'))
const date = new Date().toLocaleDateString('sv-SE')
const base = { kind: 'event', date, done: false }
const events = [{ ...base, id: 'timed', text: 'Timed', start: '09:00', end: '10:00' }, { ...base, id: 'all', text: 'All' }]
put('todos.json', [null, ...events])
let warnings = 0
dialog.showMessageBox = async () => { warnings++; return { response: 0 } }
put('wiki.json', [{ id: 'doc', title: 'Test', type: 'doc', parentId: null, content: 'old', order: 0, updatedAt: new Date().toISOString() }])
let step = 0
function fail(err) {
  console.error(err)
  app.exit(1)
}
dialog.showErrorBox = (_, message) => fail(message)
setTimeout(() => fail('editor smoke timeout at step ' + step), 20000).unref()

app.on('browser-window-created', (_, win) => {
  win.show = () => {}
  const wc = win.webContents
  win.setSize(1400, 820)
  const run = code => wc.executeJavaScript(code)
  const click = async selector => {
    for (let i = 0; i < 100; i++) {
      if (await run(`!!document.querySelector('${selector}')`)) {
        await run(`document.querySelector('${selector}').click()`)
        await wait(50)
        return
      }
      await wait(50)
    }
    throw Error('missing ' + selector)
  }
  async function checkPhotoNavigation() {
    await click('.cal-roadmap-btn')
    await run(`{
      window.photoErrors = []
      window.addEventListener('unhandledrejection', e => photoErrors.push(String(e.reason)))
      window.dropPhotos = async () => {
        const canvas = document.createElement('canvas')
        const blob = await new Promise(done => canvas.toBlob(done))
        const dataTransfer = new DataTransfer()
        for (let i = 0; i < 3; i++) dataTransfer.items.add(new File([blob], i + '.png', {type: 'image/png'}))
        document.querySelector('.rm-scroll').dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, clientX: 320, clientY: 200 }))
      }
      window.originalBitmap = window.createImageBitmap
      void 0
    }`)
    for (const selector of ['.rm-year p button:first-child', '.rm-top .cal-icon-btn']) {
      await run(`{
        window.decodeCount = 0
        const ready = new Promise(resolve => { window.resumeDecode = resolve })
        window.createImageBitmap = async blob => { decodeCount++; await ready; return originalBitmap(blob) }
        dropPhotos()
      }`)
      assert.equal(await run('decodeCount'), 2)
      await click(selector)
      await run('window.createImageBitmap = originalBitmap; resumeDecode()')
      await wait(150)
      assert.deepEqual(await run('photoErrors'), [])
      assert.equal(fs.existsSync(join(data, 'photos')), false)
      assert.equal(fs.existsSync(join(data, 'board.json')), false)
    }
    await click('.cal-roadmap-btn')
    await run('dropPhotos()')
    for (let i = 0; i < 80 && !fs.existsSync(join(data, 'board.json')); i++) await wait(50)
    assert.equal(read('board.json').filter(t => t.photo).length, 3)
    assert.equal(fs.readdirSync(join(data, 'photos')).length, 3)
    await click('.rm-top .cal-icon-btn')
  }
  async function check() {
    if (step === 1) {
      assert.equal(read('journals.json')[0].content, 'journal-f5')
      assert.equal(read('wiki.json')[0].content, 'note-f5')
    }
    const action = step ? 'quit' : 'f5'
    await click('[aria-label="2 days"]')
    if (step === 0) {
      assert.deepEqual(read('todos.json'), events)
      assert.equal(warnings, 1)
      for (const selector of ['.cal-event', '.cal-event-resize:not(.top)', '.cal-chip-event', '.cal-col']) {
        await run(`{
          const el = document.querySelector('${selector}')
          const r = el.getBoundingClientRect()
          el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: r.left + 4, clientY: r.top + 4 }))
        }`)
        await wait(30)
        await run(`{
          const r = document.querySelector('.cal-col').getBoundingClientRect()
          window.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + 20, clientY: innerHeight / 2 }))
        }`)
        await wait(30)
        await run("window.dispatchEvent(new PointerEvent('pointercancel'))")
        await wait(30)
        assert.equal(await run("!!document.querySelector('.cal-event.draft, .drop-target')"), false)
        assert.equal(await run('window.api.flushRecords()'), true)
        assert.deepEqual(read('todos.json'), events)
      }
      await checkPhotoNavigation()
    }
    await click('.wiki-row-main')
    const edit = suffix => run(`for (const [selector, value] of [['.journal-textarea', 'journal-${suffix}'], ['.note-textarea', 'note-${suffix}']]) {
      const input = document.querySelector(selector)
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }`)
    // 임시 파일 경로를 막는다. F5·종료가 취소되고 다시 저장할 수 있어야 한다.
    const locked = join(data, 'wiki.json.sync.tmp')
    fs.mkdirSync(locked)
    await edit('draft')
    const leave = () => action === 'f5' ? wc.sendInputEvent({ type: 'keyDown', keyCode: 'F5' }) : app.quit()
    const blocked = once(wc.ipc, 'app:prepared')
    leave()
    const [, saved] = await blocked
    assert.equal(saved, false)
    assert.equal(read('wiki.json')[0].content, step ? 'note-f5' : 'old')
    assert.equal(await run('document.querySelector(".note-textarea").value'), 'note-draft')
    fs.rmdirSync(locked)
    await edit(action)
    step++
    leave()
  }
  wc.on('did-finish-load', () => check().catch(fail))
})
app.on('will-quit', () => {
  try {
    assert.equal(step, 2)
    assert.equal(read('journals.json')[0].content, 'journal-quit')
    assert.equal(read('wiki.json')[0].content, 'note-quit')
    console.log('OK failed save blocked F5 and quit, latest edits saved, startup recovered, cancelled drags discarded and board navigation verified')
  } catch (err) { fail(err) }
})
require('../out/main/index.js')
