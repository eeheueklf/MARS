import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { revert } from '../utils/restore'

const RETRY_MS = 2000

// 보기 전용 — 다른 PC 의 기록 폴더를 읽기만 한다 (켜고 끌 때 앱을 다시 켜므로 바뀌지 않는 값).
// 저장은 여기서 막고, 화면은 이 값으로 고치는 조작을 감춘다 (CalendarApp.css 의 .view-only)
export const VIEW_ONLY = !!window.api.viewFolder

// 아직 불러오지 못한 기록의 수 — 하나라도 있으면 화면이 알린다 (그동안은 저장도 막혀 있다)
let failing = 0
const failListeners = new Set<() => void>()
function addFailing(n: number): void {
  failing += n
  failListeners.forEach(fn => fn())
}
const subscribeFailing = (fn: () => void) => {
  failListeners.add(fn)
  return () => { failListeners.delete(fn) }
}
export const useLoadFailed = (): boolean => useSyncExternalStore(subscribeFailing, () => failing > 0)

// 저장이 안 되고 있나 — 메인 프로세스가 파일에 거듭 못 쓰면 알린다. 써질 때까지 스스로 다시 쓴다
export function useSaveFailing(): boolean {
  const [failing, setFailing] = useState(false)
  useEffect(() => {
    const off = window.api.onSaveFailing(setFailing)
    window.api.isSaveFailing().then(setFailing).catch(() => {})
    return off
  }, [])
  return failing
}

// 저장 — 값을 그대로 주거나, 지금 값에서 다음 값을 만드는 함수를 준다.
// 지금 값에서 만드는 변경(추가·고치기·지우기)은 함수로 줄 것: 다시 그려지기 전에 잇달아 저장해도 앞의 것이 사라지지 않는다.
export type Save<D> = (next: D | ((current: D) => D), commit?: () => boolean) => boolean

// 기록 파일 하나를 불러오고 저장한다. empty 는 불러오기 전의 값.
// 불러오기 전에는 저장하지 않는다 (빈 값에 얹어 저장하면 기록 전체를 덮어쓴다). 못 불러오면 잠시 뒤 다시 읽는다.
// 보기 전용이면 저장하지 않고, 폴더의 파일이 바뀔 때마다 다시 읽는다.
function useStored<D>(load: () => Promise<D>, write: (data: D) => unknown, empty: D): [D, Save<D>, boolean] {
  const [data, setData] = useState<D>(empty)
  const latest = useRef<D>(empty)  // 가장 최근 값 — 다시 그려지기 전에도 최신
  const loaded = useRef(false)

  useEffect(() => {
    let alive = true
    let retry: ReturnType<typeof setTimeout> | undefined
    let request = 0
    let failed = false  // 이 기록을 못 불러오는 중 (알림에 세어 둔 상태)
    const setFailed = (v: boolean) => {
      if (failed === v) return
      failed = v
      addFailing(v ? 1 : -1)
    }
    const read = () => {
      clearTimeout(retry)
      const mine = ++request
      load().then(d => {
        if (!alive || mine !== request) return
        setFailed(false)
        loaded.current = true
        latest.current = d
        setData(d)
      }).catch(err => {
        console.error('[records] load failed', err)
        if (!alive || mine !== request) return
        // 이전에 불러온 값은 유지하고 감시 알림이 오지 않아도 다시 시도한다.
        setFailed(true)
        retry = setTimeout(read, RETRY_MS)
      })
    }
    read()
    const off = VIEW_ONLY
      ? window.api.onDataChanged(key => { if (key === 'records') read() })
      : undefined
    return () => { alive = false; clearTimeout(retry); setFailed(false); off?.() }
  }, [])

  const save: Save<D> = (next, commit) => {
    if (VIEW_ONLY || !loaded.current) return false
    const value = typeof next === 'function' ? (next as (current: D) => D)(latest.current) : next
    if (Object.is(value, latest.current)) return true
    // 여러 파일을 바꾸는 작업은 메인이 모두 저장한 뒤에만 화면에 반영한다.
    if (commit && !commit()) return false
    latest.current = value
    setData(value)
    if (!commit) write(value)
    return true
  }

  return [data, save, loaded.current]
}

// 목록으로 된 기록 (할 일·메모·일기·노트)
export function useRecords<T>(load: () => Promise<T[]>, write: (data: T[]) => unknown): [T[], Save<T[]>, boolean] {
  return useStored<T[]>(load, write, [])
}

// run 이 바꾼 것을 무르는 함수를 돌려준다 (바뀐 것이 없으면 null)
export const trackChange = <T extends { id: string }>(save: Save<T[]>) => (run: () => void): (() => void) | null => {
  let before: T[] = [], after = before
  save(all => { before = after = all; return all })
  run()
  save(all => { after = all; return all })
  const undo = revert(before, after)
  return undo && (() => save(undo))
}
