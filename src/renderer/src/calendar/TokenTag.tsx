import { DayUsage } from '../types/claudeUsage'

// 950 · 1.1k · 800k · 1.2m
function formatTokens(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'b'
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'm'
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k'
  return String(n)
}

// 날짜 옆 작은 태그 — 그 날 Claude Code 출력 토큰 (합계는 캐시 읽기가 대부분이라 일한 양이 안 보인다).
// 마우스를 올리면 나머지 내역.
export function TokenTag({ usage }: { usage?: DayUsage }) {
  if (!usage || usage.output === 0) return null
  const detail = [
    `출력 ${formatTokens(usage.output)}`,
    `입력 ${formatTokens(usage.input)}`,
    `캐시 쓰기 ${formatTokens(usage.cacheWrite)}`,
    `캐시 읽기 ${formatTokens(usage.cacheRead)}`,
    `응답 ${usage.messages.toLocaleString()}회`,
  ].join(' · ')
  return <span className="cal-token-tag" title={`Claude Code — ${detail}`}>{formatTokens(usage.output)}</span>
}
