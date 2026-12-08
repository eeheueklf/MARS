// 기간 메모 — 그 주에 적어 두고 보는 한 줄 (예전 주간 할 일을 대신함)
// 키: 'week:<그 주 일요일 YYYY-MM-DD>'
export type PeriodNotes = Record<string, string>

export const weekNoteKey = (weekStart: string) => `week:${weekStart}`

// 클라우드와 합칠 때는 이 기기 쪽을 우선
export const mergePeriodNotes = (cloud: PeriodNotes, local: PeriodNotes): PeriodNotes => ({ ...cloud, ...local })
