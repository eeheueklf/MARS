import { useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { useDismiss } from '../hooks/useDismiss'

// 보드에 더할 것 고르기 — + 버튼을 누르면 뜬다
export function AddMenu({ items }: { items: { label: string; onPick: () => void }[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))

  return (
    <div className="cal-range" ref={ref}>
      <button className="cal-icon-btn rm-add" onClick={() => setOpen(!open)} aria-expanded={open} title={L.roadmap.add} aria-label={L.roadmap.add}><Icon name="plus" /></button>
      {open && (
        <div className="cal-range-pop cal-goal-pop rm-add-pop">
          {items.map(i => <button key={i.label} onClick={() => { setOpen(false); i.onPick() }}>{i.label}</button>)}
        </div>
      )}
    </div>
  )
}
