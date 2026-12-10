import { useEffect, useState } from 'react'

// 기록 파일 하나를 불러오고 저장한다. empty 는 불러오기 전의 값.
// 보기 전용이면 저장하지 않고, 폴더의 파일이 바뀔 때마다 다시 읽는다.
export function useStored<D>(load: () => Promise<D>, write: (data: D) => unknown, empty: D): [D, (next: D) => void] {
  const [data, setData] = useState<D>(empty)

  useEffect(() => {
    load().then(setData)
    if (!window.api.viewFolder) return
    return window.api.onDataChanged(key => {
      if (key === 'records') load().then(setData)
    })
  }, [])

  const save = (next: D) => {
    if (window.api.viewFolder) return
    setData(next)
    write(next)
  }

  return [data, save]
}

// 목록으로 된 기록 (할 일·메모·일기·노트)
export function useRecords<T>(load: () => Promise<T[]>, write: (data: T[]) => unknown): [T[], (next: T[]) => void] {
  return useStored<T[]>(load, write, [])
}
