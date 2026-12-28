import { useEffect, useRef, useState } from 'react'
import type { ActivityProposal, LiveActivity } from '../../../shared/claude'
import { useSettings } from './useSettings'
import { isSampleProposal, markSampleHandled, sampleProposals } from './sampleProposals'

// 코딩 작업 제안 — 켤 때와 날짜가 바뀔 때(today), 설정을 바꿨을 때, 그리고 refresh 를 부를 때 다시 받는다.
// 대화 기록 읽기와 이름 짓기는 main 프로세스가 하므로 화면은 기다리지 않는다. 설정이 꺼져 있으면 빈 목록.
export function useActivityProposals(today: string) {
  const [proposals, setProposals] = useState<ActivityProposal[]>([])
  const [reload, setReload] = useState(0)
  const enabled = useSettings().activityEnabled  // 설정에서 켰나 (새로 받기 버튼을 보일지)
  const [loading, setLoading] = useState(false)
  const generation = useRef(0)
  useEffect(() => window.api.onGithubStatus(status => {
    if (status.status === 'ok') return
    generation.current++
    setProposals(ps => ps.filter(p => !p.estimated))
  }), [])

  useEffect(() => {
    if (window.api.viewFolder) return  // 보기 전용 — 확정해도 저장되지 않으므로 제안하지 않는다
    let alive = true
    const account = generation.current
    setLoading(true)
    window.api.loadActivityProposals()
      // 개발 모드에서는 설정을 켰을 때 예시 제안을 앞에 붙인다
      .then(p => {
        if (!alive) return
        const visible = account === generation.current ? p : p.filter(item => !item.estimated)
        setProposals(import.meta.env.DEV && enabled ? [...sampleProposals(today), ...visible] : visible)
      })
      .catch(() => { /* 다음에 다시 */ })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [today, reload, enabled])

  useEffect(() => window.api.onDataChanged(key => {
    if (key === 'activity') setReload(n => n + 1)
  }), [])

  // 확정(할 일로 추가한 뒤)·무시 — 화면에서 바로 빼고 다시 뜨지 않게 기록한다
  const resolve = (id: string, action: 'accepted' | 'dismissed') => {
    setProposals(ps => ps.filter(p => p.id !== id))
    if (isSampleProposal(id)) markSampleHandled(id)  // 예시는 파일에 기록하지 않는다
    else if (action === 'dismissed') window.api.dismissActivityProposal(id)
  }

  return { proposals, resolve, enabled, loading, refresh: () => setReload(n => n + 1) }
}

// 지금 Claude Code 로 작업 중인 구간 — main 프로세스가 5분마다, 그리고 제안을 새로 받을 때 보고 바뀌면 알려 준다. 없으면(또는 설정이 꺼져 있으면) null
export function useLiveActivity(): LiveActivity | null {
  const [live, setLive] = useState<LiveActivity | null>(null)
  useEffect(() => {
    let alive = true
    window.api.getLiveActivity().then(l => { if (alive) setLive(l) })
    const off = window.api.onLiveActivity(setLive)
    return () => { alive = false; off() }
  }, [])
  return live
}
