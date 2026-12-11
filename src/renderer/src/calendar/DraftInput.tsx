import { useRef, useState } from 'react'
import { L } from '../i18n'

// 제목 입력 — Enter·바깥 클릭이면 저장, Esc 나 빈 제목이면 취소.
// 새 일정이면 빈 칸에서, 있는 항목의 제목을 고칠 때는 initial 에 지금 제목을 준다 (전체가 선택된 채로 열린다)
export function DraftInput({ initial = '', onCommit, onCancel }: { initial?: string; onCommit: (text: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(initial)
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
      onFocus={e => { if (initial) e.target.select() }}
      onBlur={() => finish(true)}
      onDoubleClick={e => e.stopPropagation()}
      onPointerDown={e => e.stopPropagation()}
    />
  )
}
