import { useEffect, useState } from 'react'
import { UsageByDay } from '../types/claudeUsage'

// Claude Code 날짜별 토큰 사용량 — 켤 때 한 번, 그 뒤로는 6시간마다
export function useClaudeUsage(): UsageByDay {
  const [usage, setUsage] = useState<UsageByDay>({})
  useEffect(() => {
    let alive = true
    const load = () => window.api.loadClaudeUsage().then(u => { if (alive) setUsage(u) })
    load()
    const id = setInterval(load, 6 * 60 * 60_000)
    return () => { alive = false; clearInterval(id) }
  }, [])
  return usage
}
