import type { DayUsage, UsageByDay } from '../../../shared/claude'
import { L } from '../i18n'

// 950 · 1.1k · 800k · 1.2m
export function formatTokens(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'b'
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e8 ? 0 : 1) + 'm'
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'k'
  return String(n)
}

// 평소 하루 사용량 — 쓴 날들의 출력 토큰 중앙값. 기록이 일주일치도 안 되면 0 (아직 평소를 모른다)
export function typicalOutput(all: UsageByDay): number {
  const outs = Object.values(all).map(u => u.output).filter(n => n > 0).sort((a, b) => a - b)
  if (outs.length < 7) return 0
  const mid = outs.length >> 1
  return outs.length % 2 ? outs[mid] : (outs[mid - 1] + outs[mid]) / 2
}

// 평소의 몇 배부터 색으로 강조하나 — 많음(주황), 아주 많음(빨강)
const HIGH = 2
const VERY_HIGH = 5

// 날짜 옆 작은 태그 — 그 날 Claude Code 출력 토큰 (합계는 캐시 읽기가 대부분이라 일한 양이 안 보인다).
// 평소(typical)보다 많이 쓴 날은 색으로 강조한다. 마우스를 올리면 나머지 내역.
// quiet: 바탕 없이 숫자만, 아주 많이 쓴 날만 빨간 글씨 — 월 보기는 서른 날이 한꺼번에 보여 바탕색이 일정보다 튄다
// workMinutes: 그 날 묶은 작업의 시간 — 숫자 옆에 시간 단위로 어림해 옅게 적고, 정확한 시간은 마우스를 올리면 보인다
export function TokenTag({ usage, typical, quiet, workMinutes = 0 }: { usage?: DayUsage; typical: number; quiet?: boolean; workMinutes?: number }) {
  const workTime = workMinutes > 0 && L.date.duration(workMinutes < 60 ? workMinutes : Math.round(workMinutes / 60) * 60)
  const workTitle = workTime && L.cal.workTime(L.date.duration(workMinutes))
  if (!usage || usage.output === 0) return workTime ? <span className="cal-token-tag quiet" title={workTitle || undefined}>{workTime}</span> : null
  const times = typical > 0 ? usage.output / typical : 0
  const level = times >= VERY_HIGH ? ' very-high' : times >= HIGH ? ' high' : ''
  const detail = [
    `${L.tokens.output} ${formatTokens(usage.output)}`,
    `${L.tokens.input} ${formatTokens(usage.input)}`,
    `${L.tokens.cacheWrite} ${formatTokens(usage.cacheWrite)}`,
    `${L.tokens.cacheRead} ${formatTokens(usage.cacheRead)}`,
    L.tokens.responses(usage.messages.toLocaleString()),
  ].join(' · ')
  const title = `Claude Code — ${detail}${level ? `\n${L.tokens.timesUsual(times.toFixed(1))}` : ''}`
  return (
    <span className={`cal-token-tag${level}${quiet ? ' quiet' : ''}`} title={workTitle ? `${workTitle}\n${title}` : title}>
      {formatTokens(usage.output)}{workTime && <span className="cal-token-work"> · {workTime}</span>}
    </span>
  )
}
