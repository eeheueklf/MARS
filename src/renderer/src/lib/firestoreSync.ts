import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db, auth } from './firebase'

type SyncKey = 'todos' | 'notes' | 'journals' | 'wiki'

// 즉시 push — useAuth 초기 동기화처럼 완료를 await 해야 하는 경로에서 사용.
export async function pushData(key: SyncKey, data: unknown): Promise<void> {
  const user = auth.currentUser
  if (!user) return
  await setDoc(doc(db, 'users', user.uid, 'data', key), { value: data })
}

// 키별 디바운스된 push. 짧은 시간에 몰리는 연속 저장을 한 번의 네트워크 요청으로 묶는다.
const PUSH_DEBOUNCE_MS = 300
// 큐잉 시점의 uid를 함께 저장해, flush 시점에 유저가 바뀌었으면 쓰기를 버린다
// (다른 유저 문서에 이전 유저 데이터가 기록되는 사고 방지).
type Pending = { data: unknown; uid: string; timer: ReturnType<typeof setTimeout> }
const pendingPushes = new Map<SyncKey, Pending>()

function flushOne(key: SyncKey): Promise<void> {
  const pending = pendingPushes.get(key)
  if (!pending) return Promise.resolve()
  clearTimeout(pending.timer)
  pendingPushes.delete(key)
  const current = auth.currentUser
  if (!current || current.uid !== pending.uid) return Promise.resolve()
  return setDoc(doc(db, 'users', pending.uid, 'data', key), { value: pending.data })
    .catch(err => { console.warn('[firestoreSync] push failed', key, err) })
}

export function queuePush(key: SyncKey, data: unknown): void {
  const user = auth.currentUser
  if (!user) return
  const uid = user.uid
  const existing = pendingPushes.get(key)
  if (existing) clearTimeout(existing.timer)
  const timer = setTimeout(() => { flushOne(key) }, PUSH_DEBOUNCE_MS)
  pendingPushes.set(key, { data, uid, timer })
}

export async function flushPendingPush(): Promise<void> {
  const keys = Array.from(pendingPushes.keys())
  await Promise.all(keys.map(flushOne))
}

// 창이 닫히기 직전에 대기 중인 push를 최대한 flush 시도 (베스트 에포트).
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => { flushPendingPush() })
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
  // planner·periodNotes(주간 한 줄 메모)는 기능을 없앴지만 예전에 올라간 기록이 남아 있을 수 있어 같이 비운다
  const empty: Record<SyncKey | 'planner' | 'periodNotes', unknown> = { todos: [], notes: [], journals: [], wiki: [], periodNotes: {}, planner: {} }
  await Promise.all(
    Object.entries(empty).map(([key, val]) =>
      setDoc(doc(db, 'users', uid, 'data', key), { value: val })
    )
  )
}

export function mergeById<T extends { id: string }>(cloud: T[], local: T[]): T[] {
  const localIds = new Set(local.map(x => x.id))
  return [...local, ...cloud.filter(x => !localIds.has(x.id))]
}
