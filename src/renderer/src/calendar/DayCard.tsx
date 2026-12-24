import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../i18n'
import { Todo, offFocus } from '../types/todo'
import { Icon } from '../components/Icon'
import { useDismiss } from '../hooks/useDismiss'
import { formatShortDate } from '../utils/date'
import { AllDayChip } from './TimeGrid'

const GAP = 8
const BAR = 64  // 아래쪽 달력 막대 자리 — 고른 것을 고치는 막대를 가리지 않게

export interface DayCardItem { todo: Todo; time?: string }

interface Props {
  day: string
  opener: HTMLElement   // 이 카드를 연 버튼 — 옆에 뜨고, 닫으면 포커스가 돌아간다
  items: DayCardItem[]
  selectedId: string | null
  focusColor: string | null
  onSelect: (id: string | null) => void
  onUpdate: (id: string, patch: Partial<Todo>) => void
  onOpenDay: (date: string) => void
  onClose: () => void
}

// 월 보기의 칸에 다 못 적은 그날 목록, 주 보기에서 합친 작업 블록 안의 목록 — 달력을 떠나지 않고 칸(블록) 옆에 펼친다.
// 여기서 고르면 아래 막대에서 바로 고친다. 날짜를 누르면 2일 보기로
export function DayCard({ day, opener, items, selectedId, focusColor, onSelect, onUpdate, onOpenDay, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, true, onClose, opener)

  // 칸의 오른쪽 → 왼쪽 순으로 자리가 있는 곳에
  useLayoutEffect(() => {
    const el = ref.current!
    const cell = (opener.closest('.cal-month-cell') ?? opener).getBoundingClientRect()
    const w = el.offsetWidth, h = el.offsetHeight
    const right = cell.right + GAP
    el.style.left = `${right + w <= innerWidth - GAP ? right : Math.max(GAP, cell.left - GAP - w)}px`
    el.style.top = `${Math.max(GAP, Math.min(cell.top, innerHeight - BAR - h))}px`
  }, [opener, items.length])

  useLayoutEffect(() => {
    const el = ref.current!
    el.focus()
    return () => {
      // 카드 안에 있던 포커스를 연 버튼으로 돌려준다
      if (opener.isConnected && el.contains(document.activeElement)) opener.focus()
    }
  }, [opener])

  return createPortal(
    <div ref={ref} className="cal-daycard" role="dialog" aria-label={formatShortDate(day)} tabIndex={-1}>
      <button className="cal-daycard-head" title={L.cal.openDay} onClick={() => onOpenDay(day)}>
        {formatShortDate(day)}<Icon name="right" size={14} />
      </button>
      <div className="cal-daycard-list">
        {items.map(({ todo, time }) => (
          <div key={todo.id} className="cal-daycard-row">
            <AllDayChip
              todo={todo}
              time={time}
              selected={todo.id === selectedId}
              dim={offFocus(todo, focusColor)}
              dragging={false}
              landClass=""
              onSelect={() => onSelect(todo.id)}
              onGrab={e => { if (e.button === 0) onSelect(todo.id) }}
              onToggle={() => onUpdate(todo.id, { done: !todo.done })}
              onRename={text => onUpdate(todo.id, { text })}
              onCommitDraft={() => {}}
              onCancelDraft={() => {}}
            />
            {time && <span className="cal-daycard-time">{time}</span>}
          </div>
        ))}
      </div>
    </div>,
    document.body,
  )
}
