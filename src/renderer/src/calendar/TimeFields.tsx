import { KeyboardEvent as ReactKeyboardEvent, useLayoutEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { DAY_MINUTES, moveStart, readTime, shortTime, stepTime, timeSpan, withEnd } from './model'

// 달력에서 지금 고른 블록·칩 — 키보드로 막대와 오갈 때 찾는다
export const SELECTED_ITEM = ['.cal-event', '.cal-chip', '.cal-chip *'].map(s => `${s}[aria-pressed="true"]`).join()

type Time = { start: string; end: string }

interface FieldProps {
  label: string
  minutes: number | null          // 지금 시각 (분). 종일이면 null
  onSet: (minutes: number) => void
  onStep: (dir: 1 | -1) => void
}

// 시각 한 칸 — 숫자로 적고 Enter 나 바깥 클릭이면 저장, 읽을 수 없는 글이면 원래대로. ↑·↓ 는 누를 때마다 바로 바꾼다.
// Esc 는 적던 것을 버리고, 적던 것이 없으면 고른 블록으로 돌아간다
export function TimeField({ label, minutes, onSet, onStep }: FieldProps) {
  const [text, setText] = useState<string | null>(null)  // 고치는 중인 글 (없으면 지금 시각을 보인다)

  const ref = useRef<HTMLInputElement>(null)

  // 저장하거나 되돌린 뒤에도 칸에 머물면 전체를 골라 둔다 — 이어서 바로 새 시각을 적게
  useLayoutEffect(() => {
    if (text === null && document.activeElement === ref.current) ref.current!.select()
  }, [text, minutes])

  const commit = () => {
    const m = text === null ? null : readTime(text)
    setText(null)
    if (m !== null) onSet(m)
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commit()
    else if (e.key === 'Escape') {
      if (text !== null) setText(null)
      else (document.querySelector<HTMLElement>(SELECTED_ITEM) ?? e.currentTarget).focus()
    }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      setText(null)
      onStep(e.key === 'ArrowUp' ? 1 : -1)
    } else return
    e.preventDefault()
  }

  return (
    <input
      ref={ref}
      className="cal-bar-time"
      inputMode="numeric"
      aria-label={label}
      title={L.toolbar.timeHint(label)}
      placeholder={L.common.time}
      value={text ?? (minutes === null ? '' : shortTime(minutes))}
      onChange={e => setText(e.target.value)}
      onFocus={e => e.target.select()}
      onKeyDown={onKeyDown}
      onBlur={commit}
    />
  )
}

// 막대에 두는 시작·끝 시각 — 시작을 바꾸면 블록을 끌어 옮길 때처럼 길이를 지키고, 끝을 바꾸면 길이가 바뀐다
export function TimeFields({ item, onChange }: { item: { start: string; end?: string }; onChange: (time: Time) => void }) {
  const span = timeSpan(item)
  const setStart = (m: number) => { if (m < DAY_MINUTES && m !== span.start) onChange(moveStart(span, m)) }
  const setEnd = (m: number) => {
    const time = withEnd(span.start, m)
    if (time && time.end !== item.end) onChange(time)
  }

  return (
    <div className="cal-bar-times">
      <TimeField
        label={L.event.start} minutes={span.start} onSet={setStart}
        onStep={dir => setStart(Math.min(DAY_MINUTES - 5, stepTime(span.start, dir)))}
      />
      <span aria-hidden>–</span>
      <TimeField
        label={L.event.end} minutes={span.end} onSet={setEnd}
        onStep={dir => {
          const end = stepTime(span.end, dir)
          if (end > span.start && end < span.start + DAY_MINUTES) setEnd(end)
        }}
      />
      {/* 끝이 시작보다 이르면 자정을 넘긴 것 */}
      {span.end > DAY_MINUTES && <span className="cal-bar-next-day">{L.toolbar.nextDay}</span>}
    </div>
  )
}
