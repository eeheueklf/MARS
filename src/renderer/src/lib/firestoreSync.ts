import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db, auth } from './firebase'

type SyncKey = 'todos' | 'notes' | 'journals' | 'planner' | 'wiki'

export async function pushData(key: SyncKey, data: unknown): Promise<void> {
  const user = auth.currentUser
  if (!user) return
  await setDoc(doc(db, 'users', user.uid, 'data', key), { value: data })
}

export async function pullData<T>(
  key: SyncKey,
  local: T,
  merge?: (cloud: T, local: T) => T
): Promise<T> {
  const user = auth.currentUser
  if (!user) return local
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'data', key))
    if (!snap.exists()) return local
    const cloud = snap.data().value as T
    return merge ? merge(cloud, local) : cloud
  } catch {
    return local
  }
}

export async function clearCloudData(uid: string): Promise<void> {
  const empty: Record<SyncKey, unknown> = { todos: [], notes: [], journals: [], planner: {}, wiki: [] }
  await Promise.all(
    (Object.entries(empty) as [SyncKey, unknown][]).map(([key, val]) =>
      setDoc(doc(db, 'users', uid, 'data', key), { value: val })
    )
  )
}

export function mergeById<T extends { id: string }>(cloud: T[], local: T[]): T[] {
  const localIds = new Set(local.map(x => x.id))
  return [...local, ...cloud.filter(x => !localIds.has(x.id))]
}
