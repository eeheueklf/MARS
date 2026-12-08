// Claude Code 토큰 사용량 — main/claudeUsage.ts 가 모아서 넘겨 주는 모양
export interface DayUsage {
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
  messages: number                 // 응답 수
  models: Record<string, number>   // 모델별 출력 토큰
}

export type UsageByDay = Record<string, DayUsage>  // 키: 'YYYY-MM-DD'
