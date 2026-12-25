// 설정 — 이 기기에만 두는 것. data/settings.json 한 파일에 담는다.
// main/storage.ts 가 읽고 쓰고, 화면은 켤 때 한 번 받아 쓴다 (preload 의 api.settings).
// 항목을 더할 때: 타입·기본값·검사(valid) 세 곳에 적으면 된다. 화면이 바꿀 수 없는 것은 LOCKED 에도.

import type { LanguageSetting } from './i18n'

export type ThemeSource = 'system' | 'light' | 'dark'
export type RemindMinutes = 0 | 5 | 10 | 30
export type WeekStartDay = 0 | 1   // 0 일요일, 1 월요일

export type Settings = {
  version: 1                       // 파일 모양이 바뀌면 올린다 (이 값이 없는 파일은 우리 것이 아니다)
  theme: ThemeSource               // 밝게·어둡게·시스템 따라
  language: LanguageSetting        // 한국어·영어·시스템 따라
  colors: Record<string, string>   // 바꾼 색 — 팔레트의 원래 색 → 바꾼 색
  colorNames: Record<string, string>  // 색에 붙인 이름 — 팔레트의 원래 색 → 이름
  weekStart: WeekStartDay          // 한 주 시작 요일
  holidays: boolean | null         // 우리나라 공휴일 표시 (null 이면 고르지 않은 것 — 한국어로 쓸 때만 보인다)
  remindMinutes: RemindMinutes     // 일정 시작 몇 분 전에 알리나 (0 이면 알리지 않는다)
  usageEnabled: boolean            // 날짜별 토큰 사용량 표시 (Claude Code 대화 기록을 읽는다)
  activityEnabled: boolean         // 코딩 작업 제안 (Claude Code 대화 기록을 읽는다)
  activityDays: number             // 며칠 전까지 제안하나 (1 ~ MAX_ACTIVITY_DAYS)
  activityNotify: boolean          // 코딩 작업이 끝나면 알린다 (제안을 켰을 때만)
  githubEnabled: boolean           // GitHub 의 내 PR 에서도 작업 시간을 어림해 제안한다 (제안을 켰을 때만, 인터넷에 접속한다)
  viewFolder: string | null        // 보기 전용으로 읽는 다른 PC 의 기록 폴더 (바꾸면 앱을 다시 켠다)
}

export const MAX_ACTIVITY_DAYS = 30

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  theme: 'system',
  language: 'system',
  colors: {},
  colorNames: {},
  weekStart: 0,
  holidays: null,
  remindMinutes: 10,
  usageEnabled: true,
  activityEnabled: false,
  activityDays: 7,
  activityNotify: true,
  githubEnabled: false,
  viewFolder: null,
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const isStringRecord = (v: unknown) => isRecord(v) && Object.values(v).every(c => typeof c === 'string')

const valid: { [K in keyof Settings]: (v: unknown) => boolean } = {
  version: v => v === 1,
  theme: v => v === 'system' || v === 'light' || v === 'dark',
  language: v => v === 'system' || v === 'ko' || v === 'en',
  colors: isStringRecord,
  colorNames: isStringRecord,
  weekStart: v => v === 0 || v === 1,
  holidays: v => v === null || typeof v === 'boolean',
  remindMinutes: v => v === 0 || v === 5 || v === 10 || v === 30,
  usageEnabled: v => typeof v === 'boolean',
  activityEnabled: v => typeof v === 'boolean',
  activityDays: v => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_ACTIVITY_DAYS,
  activityNotify: v => typeof v === 'boolean',
  githubEnabled: v => typeof v === 'boolean',
  viewFolder: v => v === null || (typeof v === 'string' && v !== ''),
}
const KEYS = Object.keys(valid) as (keyof Settings)[]

// base 에 raw 의 올바른 값만 얹는다 — 모르는 키는 버리고, 잘못된 값은 base 의 것을 둔다
function merge(base: Settings, raw: unknown, keys: readonly (keyof Settings)[]): Settings {
  if (!isRecord(raw)) return base
  const picked = Object.fromEntries(keys.filter(k => k in raw && valid[k](raw[k])).map(k => [k, raw[k]]))
  return { ...base, ...picked }
}

// 파일에서 읽은 것을 믿을 수 있는 설정으로
export const sanitizeSettings = (raw: unknown): Settings => merge(DEFAULT_SETTINGS, raw, KEYS)

// 화면이 바꿀 수 있는 것 — 버전과 보기 전용 폴더(폴더 고르기 창을 거친다)는 뺀다
const LOCKED: readonly (keyof Settings)[] = ['version', 'viewFolder']
export type SettingsPatch = Partial<Omit<Settings, 'version' | 'viewFolder'>>
export const patchSettings = (current: Settings, patch: unknown): Settings =>
  merge(current, patch, KEYS.filter(k => !LOCKED.includes(k)))

// 예전에는 항목마다 파일을 따로 두었다 (theme.json · colors.json · view.json, 그리고 claude-activity.json 안의 enabled·days)
export function settingsFromLegacy(old: { theme?: unknown; colors?: unknown; view?: unknown; activity?: unknown }): Settings {
  const view = isRecord(old.view) ? old.view : {}
  const activity = isRecord(old.activity) ? old.activity : {}
  return sanitizeSettings({
    theme: old.theme,
    colors: old.colors,
    viewFolder: view.folder,
    activityEnabled: activity.enabled,
    activityDays: activity.days,
  })
}
