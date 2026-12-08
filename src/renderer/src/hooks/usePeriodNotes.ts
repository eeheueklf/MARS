import { useEffect, useRef, useState } from 'react'
import { PeriodNotes, mergePeriodNotes } from '../types/periodNotes'
import { pullData, queuePush } from '../lib/firestoreSync'
import { auth } from '../lib/firebase'

export function usePeriodNotes() {
  const [notes, setNotes] = useState<PeriodNotes>({})
  const [loaded, setLoaded] = useState(false)
  // 연속 입력 중 최신 값 기준으로 저장하기 위해
  const notesRef = useRef(notes)
  notesRef.current = notes

  useEffect(() => {
    (async () => {
      const local = ((await window.api.loadPeriodNotes()) as PeriodNotes | null) ?? {}
      const data = await pullData('periodNotes', local, mergePeriodNotes)
      setNotes(data)
      if (auth.currentUser) window.api.savePeriodNotes(data)
      setLoaded(true)
    })()
    const off = window.api.onDataChanged((key) => {
      if (key === 'all') window.api.loadPeriodNotes().then(d => setNotes((d as PeriodNotes) ?? {}))
    })
    return () => { off?.() }
  }, [])

  const save = (next: PeriodNotes) => {
    setNotes(next)
    window.api.savePeriodNotes(next)
    queuePush('periodNotes', next)
  }

  return {
    notes,
    loaded,
    // 빈 글이면 키를 지운다 (Firestore 는 undefined 를 거부하고, 빈 키가 쌓이지 않게)
    setNote: (key: string, text: string) => {
      const next = { ...notesRef.current }
      if (text.trim()) next[key] = text
      else delete next[key]
      save(next)
    },
    // 여러 기간에 한꺼번에 덧붙이기 — 기존 글 뒤에 ' · ' 로 잇는다
    appendNotes: (additions: Record<string, string>) => {
      const next = { ...notesRef.current }
      for (const [key, text] of Object.entries(additions)) {
        next[key] = next[key]?.trim() ? `${next[key]} · ${text}` : text
      }
      save(next)
    },
  }
}
