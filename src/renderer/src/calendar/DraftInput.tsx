import { useRef, useState } from 'react'
import { L } from '../i18n'

// 새 일정 제목 입력 — Enter·바깥 클릭이면 저장, Esc 나 빈 제목이면 취소
export function DraftInput({ onCommit, onCancel }: { onCommit: (text: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState('')
  const finished = useRef(false)
  const finish = (commit: boolean) => {
    if (finished.current) return
    finished.current = true
    const v = value.trim()
    if (commit && v) onCommit(v)
    else onCancel()
  }
  return (
    <input
      autoFocus
      className="cal-draft-input"
      placeholder={L.common.newEvent}
      value={value}
      onChange={e => setValue(e.target.value)}
      onKeyDown={e => {
        if (e.key === 'Enter') finish(true)
        if (e.key === 'Escape') finish(false)
        e.stopPropagation()
      }}
      onBlur={() => finish(true)}
      onPointerDown={e => e.stopPropagation()}
    />
  )
}
