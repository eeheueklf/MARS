import { useEffect, useRef } from 'react'
import { VIEW_ONLY } from '../hooks/useRecords'

// 시작일 — 연도를 치는 도중의 날짜(0002년 등)는 넘긴다. 그래서 값을 React 가 되돌려 쓰지 않게 둔다
export function StartField({ year, value, onChange }: { year: number; value: string; onChange: (day: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current!.value !== value) ref.current!.value = value }, [value])
  return (
    <input
      ref={ref}
      type="date"
      defaultValue={value}
      min={`${year - 1}-01-01`}
      max={`${year + 1}-12-31`}
      disabled={VIEW_ONLY}
      onChange={e => { if (e.target.value && e.target.validity.valid) onChange(e.target.value) }}
      onBlur={e => { e.target.value = value }}
    />
  )
}
