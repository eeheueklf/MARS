// 설정 파일 읽기·바꾸기·예전 파일에서 옮기기 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SETTINGS, sanitizeSettings, patchSettings, settingsFromLegacy } from '../src/shared/settings.ts'

test('읽은 파일 — 올바른 값만 받고 나머지는 기본값, 모르는 키는 버린다', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS)
  assert.deepEqual(sanitizeSettings('깨진 파일'), DEFAULT_SETTINGS)
  assert.deepEqual(
    sanitizeSettings({ version: 1, theme: 'dark', weekStart: 1, activityDays: 14, colors: { '#111111': '#222222' }, colorNames: { '#111111': '회사' }, 옛것: true }),
    { ...DEFAULT_SETTINGS, theme: 'dark', weekStart: 1, activityDays: 14, colors: { '#111111': '#222222' }, colorNames: { '#111111': '회사' } },
  )
  assert.deepEqual(
    sanitizeSettings({ theme: 'sepia', weekStart: 2, activityDays: 31, activityEnabled: 'yes', colors: { a: 1 }, colorNames: ['회사'], viewFolder: '' }),
    DEFAULT_SETTINGS,
  )
  assert.equal(sanitizeSettings({ activityDays: 0 }).activityDays, 7)
  assert.equal(sanitizeSettings({ activityDays: 30 }).activityDays, 30)
})

test('화면이 바꾸기 — 잘못된 값은 그대로 두고, 버전·보기 전용 폴더는 못 바꾼다', () => {
  const cur = { ...DEFAULT_SETTINGS, theme: 'dark', viewFolder: 'D:/mars' }
  assert.deepEqual(patchSettings(cur, { weekStart: 1, activityEnabled: true }), { ...cur, weekStart: 1, activityEnabled: true })
  assert.deepEqual(patchSettings(cur, { theme: 'sepia', activityDays: 99 }), cur)
  assert.deepEqual(patchSettings(cur, { viewFolder: 'C:/', version: 2 }), cur)
  assert.deepEqual(patchSettings(cur, undefined), cur)
})

test('예전 파일에서 옮기기 — theme.json · colors.json · view.json · claude-activity.json', () => {
  assert.deepEqual(
    settingsFromLegacy({
      theme: 'light',
      colors: { '#111111': '#222222' },
      view: { folder: 'D:/mars' },
      activity: { enabled: true, days: 14, names: { a: '이름' }, handled: {} },
    }),
    { ...DEFAULT_SETTINGS, theme: 'light', colors: { '#111111': '#222222' }, viewFolder: 'D:/mars', activityEnabled: true, activityDays: 14 },
  )
  // 파일이 없거나(undefined) 끈 상태({ folder: null })면 기본값
  assert.deepEqual(settingsFromLegacy({ view: { folder: null }, activity: { enabled: false, names: {}, handled: {} } }), DEFAULT_SETTINGS)
  assert.deepEqual(settingsFromLegacy({}), DEFAULT_SETTINGS)
})

test('언어 설정 — 시스템·한국어·영어만 받는다', () => {
  assert.equal(sanitizeSettings({ language: 'en' }).language, 'en')
  assert.equal(sanitizeSettings({ language: 'fr' }).language, 'system')
  assert.equal(patchSettings(DEFAULT_SETTINGS, { language: 'ko' }).language, 'ko')
})

test('GitHub 활동 제안 — 기본은 꺼짐, 켜고 끄기만 받는다', () => {
  assert.equal(DEFAULT_SETTINGS.githubEnabled, false)
  assert.equal(sanitizeSettings({ activityEnabled: true }).githubEnabled, false)
  assert.equal(patchSettings(DEFAULT_SETTINGS, { githubEnabled: 'yes' }).githubEnabled, false)
  assert.equal(patchSettings(DEFAULT_SETTINGS, { githubEnabled: true }).githubEnabled, true)
})

test('공휴일 표시 — 고르기 전에는 null, 켜고 끄기만 받는다', () => {
  assert.equal(DEFAULT_SETTINGS.holidays, null)
  assert.equal(patchSettings(DEFAULT_SETTINGS, { holidays: false }).holidays, false)
  assert.equal(patchSettings(DEFAULT_SETTINGS, { holidays: 'yes' }).holidays, null)
})
