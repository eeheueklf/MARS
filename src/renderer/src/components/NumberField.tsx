import { useState } from 'react'
import { readNumber } from '../calendar/roadmap'

interface Props {
  value: number | undefined
  label: string
  onChange: (value: number | null) => void  // 비우면 null
  positive?: boolean
  className?: string
}

// 숫자 한 칸 — 떠나거나 Enter 를 누르면 넣고, 숫자가 아니면 원래대로 돌린다
export function NumberField({ value, label, onChange, positive, className }: Props) {
  const [text, setText] = useState<string | null>(null)  // 쓰는 중인 글 — 아니면 null
  const shown = value === undefined ? '' : String(value)
  const commit = () => {
    if (text === null) return
    setText(null)
    const next = readNumber(text)
    if (next === undefined || (positive && next !== null && next <= 0) || String(next ?? '') === shown) return
    onChange(next)
  }
  return (
    <input
      className={`rm-number ${className ?? ''}`}
      inputMode="decimal"
      aria-label={label}
      value={text ?? shown}
      onChange={e => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') commit() }}
    />
  )
}
