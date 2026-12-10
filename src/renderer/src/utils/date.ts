export function parseTime(str: string): number {
  const [h, m] = str.split(':').map(Number)
  return h * 60 + (m || 0)
}

// parseTime 의 반대 — 분 → 'HH:MM' (1440 은 '24:00')
export function formatMinutes(mins: number): string {
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
}

// b - a (일)
export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b + 'T00:00:00').getTime() - new Date(a + 'T00:00:00').getTime()) / 86_400_000)
}

function localDateStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function todayStr(): string {
  return localDateStr(new Date())
}

export function getCurrentMinutes(): number {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

export function formatDate(isoString: string): string {
  const d = new Date(isoString)
  const now = new Date()
  const days = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24))

  if (days === 0) {
    return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`
  }
  if (days < 7) {
    return ['일', '월', '화', '수', '목', '금', '토'][d.getDay()] + '요일'
  }
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  const days = ['일', '월', '화', '수', '목', '금', '토']
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${days[d.getDay()]})`
}

// 한 주 시작 요일 — 0 일요일, 1 월요일. 이 기기에만 두는 설정 (설정 화면에서 바꾼다)
export type WeekStartDay = 0 | 1
const WEEK_START_KEY = 'mars.weekStart'
let weekStartDay: WeekStartDay = (() => {
  try { return localStorage.getItem(WEEK_START_KEY) === '1' ? 1 : 0 } catch { return 0 }
})()
const weekStartListeners = new Set<() => void>()

export const getWeekStartDay = (): WeekStartDay => weekStartDay
export function setWeekStartDay(day: WeekStartDay): void {
  weekStartDay = day
  try { localStorage.setItem(WEEK_START_KEY, String(day)) } catch { /* 저장 못 해도 이번 실행엔 적용 */ }
  weekStartListeners.forEach(fn => fn())
}
export function subscribeWeekStart(fn: () => void): () => void {
  weekStartListeners.add(fn)
  return () => { weekStartListeners.delete(fn) }
}

// 그 주의 첫날 'YYYY-MM-DD' — 주 보기·월 보기가 모두 여기서 시작 요일을 정한다
export function weekStartStr(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() - (d.getDay() - weekStartDay + 7) % 7)
  return localDateStr(d)
}

export function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return localDateStr(d)
}

