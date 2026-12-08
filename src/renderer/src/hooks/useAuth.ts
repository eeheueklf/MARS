import { useEffect, useState } from 'react'
import { onAuthStateChanged, signOut, User } from 'firebase/auth'
import { auth } from '../lib/firebase'
import { startGoogleLogin, handleAuthCallback } from '../lib/googleAuth'
import { pushData, pullData, mergeById, flushPendingPush } from '../lib/firestoreSync'
import { Todo } from '../types/todo'
import { Note } from '../types/note'
import { Journal } from '../types/journal'
import { WikiNode } from '../types/wiki'
import { PeriodNotes, mergePeriodNotes } from '../types/periodNotes'

async function uploadLocalData(): Promise<void> {
  const [localTodos, localNotes, localJournals, localWiki, localPeriodNotes] = await Promise.all([
    window.api.loadTodos(),
    window.api.loadNotes(),
    window.api.loadJournals(),
    window.api.loadWiki(),
    window.api.loadPeriodNotes(),
  ])
  const [todos, notes, journals, wiki, periodNotes] = await Promise.all([
    pullData('todos', localTodos as Todo[], mergeById),
    pullData('notes', localNotes as Note[], mergeById),
    pullData('journals', localJournals as Journal[], mergeById),
    pullData('wiki', localWiki as WikiNode[], mergeById),
    pullData('periodNotes', (localPeriodNotes as PeriodNotes | null) ?? {}, mergePeriodNotes),
  ])
  await Promise.all([
    pushData('todos', todos),
    pushData('notes', notes),
    pushData('journals', journals),
    pushData('wiki', wiki),
    pushData('periodNotes', periodNotes),
    window.api.saveTodos(todos),
    window.api.saveNotes(notes),
    window.api.saveJournals(journals),
    window.api.saveWiki(wiki),
    window.api.savePeriodNotes(periodNotes),
  ])
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let prevUid: string | null = null
    const unsub = onAuthStateChanged(auth, async (u) => {
      const isNewLogin = u !== null && prevUid === null
      prevUid = u?.uid ?? null
      setUser(u)
      setLoading(false)
      if (isNewLogin) await uploadLocalData()
    })
    return unsub
  }, [])

  useEffect(() => {
    return window.api.onAuthCallback(async ({ code, state }) => {
      try {
        setError(null)
        await handleAuthCallback(code, state)
      } catch {
        setError('로그인에 실패했습니다. 다시 시도해주세요.')
      }
    })
  }, [])

  const login = async () => {
    try {
      setError(null)
      await startGoogleLogin()
    } catch {
      setError('로그인을 시작할 수 없습니다.')
    }
  }

  const logout = async () => {
    // 디바운스 중이던 push를 먼저 완료시킨다. signOut 후엔 currentUser 가 null 이라 모두 drop 됨.
    // flush가 throw해도 로그아웃 자체는 반드시 진행 (미래 리팩토링 방어).
    try {
      await flushPendingPush()
    } finally {
      await signOut(auth)
    }
  }

  return { user, loading, error, login, logout }
}
