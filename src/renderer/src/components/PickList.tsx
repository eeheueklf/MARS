import { useEffect, useRef, useState } from 'react'
import { useDismiss } from '../hooks/useDismiss'
import { Icon } from './Icon'

interface Props<T> {
  items: readonly (readonly [value: T, name: string])[]
  value: T
  onPick: (value: T) => void
}

// 하나를 고르는 목록 — 떠 있는 칸 안에 둔다
export function PickList<T extends string | number>({ items, value, onPick }: Props<T>) {
  return (
    <div className="pick-list">
      {items.map(([v, name]) => (
        <button key={v} className={v === value ? 'active' : ''} aria-pressed={v === value} onClick={() => onPick(v)}>{name}</button>
      ))}
    </div>
  )
}

// 고른 것을 보이는 버튼 — 누르면 바로 아래에 목록이 뜬다.
// 목록을 body 가 아니라 여기에 그린다 — 떠 있는 칸 안에서 써도 목록을 누른 것이 그 칸의 바깥이 되지 않게
export function Picker<T extends string | number>({ label, ...list }: Props<T> & { label: string }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))
  useEffect(() => {
    if (!open) return
    pop.current!.querySelector('.active')?.scrollIntoView({ block: 'nearest' })
    pop.current!.scrollIntoView({ block: 'nearest' })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      button.current!.focus()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)  // 목록을 품은 칸도 document 에서 Esc 를 듣는다 — 그보다 먼저 듣고 목록만 닫는다
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])
  const name = list.items.find(([v]) => v === list.value)?.[1]
  return (
    <span ref={ref} className="pick">
      <button ref={button} className="pick-btn" aria-expanded={open} aria-label={`${label}: ${name}`} onClick={() => setOpen(!open)}>{name}<Icon name="down" size={12} /></button>
      {open && (
        <div ref={pop} className="pick-pop" role="dialog" aria-label={label}>
          <PickList {...list} onPick={v => { list.onPick(v); setOpen(false); button.current!.focus() }} />
        </div>
      )}
    </span>
  )
}
