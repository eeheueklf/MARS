import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { useDismiss } from '../hooks/useDismiss'
import { type Slot, sameSlot } from './goalEvents'
import { SlotFields, slotLabel } from './SlotFields'

// 주간 점검을 할 요일과 시각 — 고르면 매주 일정으로 달력에 들어간다. 바깥을 누르면 저장하고, Esc 를 누르면 그만둔다
export function ReviewDay({ review, onSave }: { review: Slot | null; onSave: (slot: Slot | null) => void }) {
  const [draft, setDraft] = useState<{ slot: Slot | null } | null>(null)  // 고치는 중인 때 (닫혀 있으면 null)
  const ref = useRef<HTMLDivElement>(null)
  const close = () => {
    const slot = draft?.slot?.days.length ? draft.slot : null
    setDraft(null)
    if (!sameSlot(slot, review)) onSave(slot)
  }
  const closeRef = useRef(close)
  closeRef.current = close
  useDismiss(ref, !!draft, () => closeRef.current())
  useEffect(() => {
    if (!draft) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      setDraft(null)
      e.stopPropagation()
    }
    document.addEventListener('keydown', onKey, true)  // useDismiss 가 저장하기 전에 듣는다
    return () => document.removeEventListener('keydown', onKey, true)
  }, [!draft])
  return (
    <div ref={ref} className="rm-review">
      <button className="rm-more" aria-expanded={!!draft} onClick={() => draft ? close() : setDraft({ slot: review })}>
        {review ? L.roadmap.inCalendar(slotLabel(review)) : L.roadmap.checkDay}
      </button>
      {draft && (
        <div className="rm-value-pop" role="dialog" aria-label={L.roadmap.checkDay}>
          <SlotFields slot={draft.slot} pick="one" onChange={slot => setDraft({ slot })} />
        </div>
      )}
    </div>
  )
}
