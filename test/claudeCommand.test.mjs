// claude 실행 파일 찾기 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findClaude } from '../src/main/claudeCommand.ts'

const win = (files, env = {}) => findClaude({
  platform: 'win32',
  home: String.raw`C:\Users\me`,
  env: { PATH: String.raw`C:\Windows;C:\Users\me\AppData\Roaming\npm`, APPDATA: String.raw`C:\Users\me\AppData\Roaming`, ...env },
  exists: f => files.includes(f),
})
const LOCAL = String.raw`C:\Users\me\.local\bin\claude.exe`
const NPM_CMD = String.raw`C:\Users\me\AppData\Roaming\npm\claude.cmd`
const NPM_EXE = String.raw`C:\Users\me\AppData\Roaming\npm\node_modules\@anthropic-ai\claude-code\bin\claude.exe`

test('기본 설치 위치가 먼저', () => {
  assert.equal(win([LOCAL, NPM_CMD, NPM_EXE]), LOCAL)
})

test('PATH 에 claude.exe 가 있으면 그 파일', () => {
  assert.equal(win([String.raw`C:\tools\claude.exe`], { PATH: String.raw`C:\Windows;C:\tools` }), String.raw`C:\tools\claude.exe`)
  // Windows 는 환경 변수 이름이 Path 로 오기도 한다
  assert.equal(win([String.raw`C:\tools\claude.exe`], { PATH: undefined, Path: String.raw`C:\tools` }), String.raw`C:\tools\claude.exe`)
})

test('npm 으로만 설치했으면 claude.cmd 가 부르는 실행 파일', () => {
  assert.equal(win([NPM_CMD, NPM_EXE]), NPM_EXE)
  // PATH 가 짧아 npm 폴더가 빠져 있어도 기본 위치는 본다
  assert.equal(win([NPM_CMD, NPM_EXE], { PATH: String.raw`C:\Windows` }), NPM_EXE)
})

test('못 찾으면 PATH 에 맡긴다', () => {
  assert.equal(win([]), 'claude')
  assert.equal(win([NPM_CMD]), 'claude')  // 실행 파일이 없는 예전 npm 패키지
})

test('Windows 가 아니면 ~/.local/bin, 그다음 PATH', () => {
  const posix = files => findClaude({ platform: 'linux', home: '/home/me', env: { PATH: '/usr/bin:/opt/bin' }, exists: f => files.includes(f) })
  assert.equal(posix(['/home/me/.local/bin/claude', '/opt/bin/claude']), '/home/me/.local/bin/claude')
  assert.equal(posix(['/opt/bin/claude']), '/opt/bin/claude')
  assert.equal(posix([]), 'claude')
})
