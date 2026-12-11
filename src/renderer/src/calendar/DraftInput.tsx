import { useRef, useState } from 'react'
import { L } from '../i18n'

interface Props {
  initial?: string     // 있는 항목의 제목을 고칠 때 — 지금 제목
  multiline?: boolean  // 시간표 블록 — 블록 안에서 줄을 바꿔 가며 제목 전체를 보면서 고친다
  onCommit: (text: string) => void
  onCancel: () => void
}

// 제목 입력 — Enter·바깥 클릭이면 저장, Esc 나 빈 제목이면 취소.
// 새 일정이면 빈 칸에서 시작한다. 있는 제목을 고칠 때는 지금 내용을 그대로 두고 (전체를 선택하지 않는다) 커서만 끝에 둔다
export function DraftInput({ initial = '', multiline, onCommit, onCancel }: Props) {
  const [value, setValue] = useState(initial)
  const finished = useRef(false)
  const finish = (commit: boolean) => {
    if (finished.current) return
    finished.current = true
    const v = value.replace(/\s+/g, ' ').trim()
    if (commit && v) onCommit(v)
    else onCancel()
  }
  const Field = multiline ? 'textarea' : 'input'
  return (
    <Field
      autoFocus
      className="cal-draft-input"
      placeholder={L.common.newEvent}
      value={value}
      onChange={e => setValue(e.target.value)}
      onKeyDown={e => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true) }
        if (e.key === 'Escape') finish(false)
        e.stopPropagation()
      }}
      onFocus={e => e.target.setSelectionRange(value.length, value.length)}
      onBlur={() => finish(true)}
      onDoubleClick={e => e.stopPropagation()}
      onPointerDown={e => e.stopPropagation()}
    />
  )
}
