import { useEffect, useState } from 'react'
import type { UsageByDay } from '../../../shared/claude'
import { useSettings } from './useSettings'

// Claude Code 날짜별 토큰 사용량 — 켤 때 한 번, 그 뒤로는 6시간마다. 설정에서 표시를 끄면 읽지 않는다
export function useClaudeUsage(): UsageByDay {
  const [usage, setUsage] = useState<UsageByDay>({})
  const enabled = useSettings().usageEnabled
  useEffect(() => {
    if (!enabled) { setUsage({}); return }
    let alive = true
    const load = () => window.api.loadClaudeUsage().then(u => { if (alive) setUsage(u) }).catch(() => { /* 다음에 다시 */ })
    load()
    const id = setInterval(load, 6 * 60 * 60_000)
    return () => { alive = false; clearInterval(id) }
  }, [enabled])
  return usage
}
