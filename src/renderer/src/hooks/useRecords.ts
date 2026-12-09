import { useEffect, useState } from 'react'

// 기록 한 종류(할 일·메모·일기·노트)를 불러오고 저장한다.
// 보기 전용이면 저장하지 않고, 폴더의 파일이 바뀔 때마다 다시 읽는다.
export function useRecords<T>(load: () => Promise<T[]>, write: (data: T[]) => unknown): [T[], (next: T[]) => void] {
  const [records, setRecords] = useState<T[]>([])

  useEffect(() => {
    load().then(setRecords)
    if (!window.api.viewFolder) return
    return window.api.onDataChanged(key => {
      if (key === 'records') load().then(setRecords)
    })
  }, [])

  const save = (next: T[]) => {
    if (window.api.viewFolder) return
    setRecords(next)
    write(next)
  }

  return [records, save]
}
