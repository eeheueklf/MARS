import { useEffect, useRef, useState } from 'react'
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
  const ref = useRef<HTMLInputElement>(null)
  const shown = value === undefined ? '' : String(value)
  const commit = () => {
    if (text === null) return
    setText(null)
    const next = readNumber(text)
    if (next === undefined || (positive && next !== null && next <= 0) || String(next ?? '') === shown) return
    onChange(next)
  }
  // 떠 있는 칸은 바깥을 누르면 blur 가 오기 전에 사라진다 (useDismiss 는 document 에서 듣는다) — 그보다 먼저 넣는다
  useEffect(() => {
    if (text === null) return
    const onDown = (e: PointerEvent) => { if (e.target !== ref.current) commit() }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  })
  return (
    <input
      ref={ref}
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
