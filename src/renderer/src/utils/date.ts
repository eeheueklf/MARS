export function parseTime(str: string): number {
  const [h, m] = str.split(':').map(Number)
  return h * 60 + (m || 0)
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

export function yesterdayStr(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return localDateStr(d)
}

export function getCurrentMinutes(): number {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

export function getTodayLabel(): string {
  const d = new Date()
  const days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']
  return `${days[d.getDay()]}, ${d.getMonth() + 1}월 ${d.getDate()}일`
}

export function archiveDateLabel(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const diff = Math.floor((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24))
  if (diff === 1) return '어제'
  const days = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']
  if (diff < 7) return days[d.getDay()]
  return `${d.getMonth() + 1}월 ${d.getDate()}일`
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

export function formatJournalDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  const days = ['일', '월', '화', '수', '목', '금', '토']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${d.getFullYear()}.${(d.getMonth() + 1).toString().padStart(2, '0')}.${d.getDate().toString().padStart(2, '0')} (${days[d.getDay()]}) — ${months[d.getMonth()].toUpperCase()}`
}

export function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  const days = ['일', '월', '화', '수', '목', '금', '토']
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${days[d.getDay()]})`
}

// 주간 할 일의 키 — 그 주 일요일 'YYYY-MM-DD'
export function weekStartStr(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() - d.getDay())
  return localDateStr(d)
}

export function thisWeekStr(): string {
  return weekStartStr(todayStr())
}

export function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T00:00:00')
  d.setDate(d.getDate() + n)
  return localDateStr(d)
}

export function addWeeks(week: string, n: number): string {
  return addDays(week, n * 7)
}

// '10/4 – 10/10'
export function formatWeekRange(week: string): string {
  const s = new Date(week + 'T00:00:00')
  const e = new Date(s)
  e.setDate(e.getDate() + 6)
  return `${s.getMonth() + 1}/${s.getDate()} – ${e.getMonth() + 1}/${e.getDate()}`
}

// 이번 주 / 다음 주 / 지난주, 그 외는 null
export function relativeWeekName(week: string): string | null {
  const cur = thisWeekStr()
  if (week === cur) return '이번 주'
  if (week === addWeeks(cur, 1)) return '다음 주'
  if (week === addWeeks(cur, -1)) return '지난주'
  return null
}

export function formatMonthLabel(year: number, month: number): string {
  return `${year}년 ${month + 1}월`
}

export function getCalendarCells(year: number, month: number): Array<string | null> {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: Array<string | null> = []

  for (let i = 0; i < firstDay; i++) cells.push(null)

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${(month + 1).toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`)
  }

  return cells
}
