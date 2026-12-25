import { ClipboardEvent, KeyboardEvent, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { useDismiss } from '../hooks/useDismiss'
import { editItems } from './model'

interface Props {
  items: string[]
  onChange: (items: string[] | undefined) => void
}

// 일정의 하위 항목 적기 — 막대의 버튼을 누르면 목록과 새 항목 칸이 뜬다. Enter 로 이어 적고, 여러 줄을 붙여 넣으면 한 줄에 하나씩.
// 쓰던 것은 칸을 떠나거나 바깥을 눌러 닫을 때 저장하고, Esc 면 버린다
export function ItemsPicker({ items, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const typing = useRef<{ at: number | null; field: HTMLInputElement } | null>(null)  // 쓰는 중인 칸 (at: 몇 번째 항목, null 이면 새 항목)

  const flush = () => {
    const t = typing.current
    typing.current = null
    if (!t) return
    const text = t.field.value
    if (t.at === null) t.field.value = ''
    if (t.at === null ? text.trim() : text !== items[t.at]) onChange(editItems(items, t.at, text))
  }
  // 닫을 때 부르는 것은 연 때의 함수라, 늘 지금 목록에 저장하게 거쳐 부른다
  const latest = useRef(flush)
  latest.current = flush
  const close = () => { latest.current(); setOpen(false) }
  useDismiss(ref, open, close)

  const fieldProps = (at: number | null) => ({
    className: 'cal-items-input',
    onChange: (e: { currentTarget: HTMLInputElement }) => { typing.current = { at, field: e.currentTarget } },
    onBlur: flush,
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.nativeEvent.isComposing) return  // 한글을 조합하는 중의 Enter
      if (e.key === 'Escape') typing.current = null
      if (e.key !== 'Enter') return
      e.preventDefault()
      flush()
      if (at !== null) ref.current?.querySelector<HTMLInputElement>('.cal-items-new')?.focus()
    },
  })
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text')
    if (!/\n/.test(text.trim())) return
    e.preventDefault()
    const field = e.currentTarget
    const before = field.value.slice(0, field.selectionStart ?? undefined)
    const after = field.value.slice(field.selectionEnd ?? undefined)
    typing.current = null
    field.value = ''
    onChange(editItems(items, null, before + text + after))
  }

  return (
    <div className="cal-range" ref={ref}>
      <button className={`cal-bar-btn cal-bar-text${items.length || open ? ' active' : ''}`} onClick={() => open ? close() : setOpen(true)} aria-expanded={open} title={L.items.title} aria-label={`${L.items.title} ${items.length || ''}`.trim()}>
        {/* 본문이 좁으면 글자 대신 아이콘 (CalendarApp.css 의 @container) */}
        <span className="cal-items-label">{L.items.title}</span>
        <span className="cal-items-icon"><Icon name="list" /></span>
        {items.length > 0 && ` ${items.length}`}
      </button>
      {open && (
        <div className="cal-range-pop cal-items-pop" role="dialog" aria-label={L.items.title}>
          {items.length > 0 && (
            <ul className="cal-items">
              {items.map((name, i) => (
                <li key={`${i}:${name}`}>
                  <input {...fieldProps(i)} defaultValue={name} aria-label={name} />
                  <button className="cal-items-del" onClick={() => onChange(editItems(items, i, ''))} title={L.items.remove} aria-label={`${name} ${L.items.remove}`}><Icon name="close" size={12} /></button>
                </li>
              ))}
            </ul>
          )}
          <input {...fieldProps(null)} className="cal-items-input cal-items-new" autoFocus onPaste={paste} placeholder={L.items.placeholder} aria-label={L.items.placeholder} />
        </div>
      )}
    </div>
  )
}
