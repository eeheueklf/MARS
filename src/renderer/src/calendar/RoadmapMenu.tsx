import { useRef, useState } from 'react'
import { L } from '../i18n'
import { useDismiss } from '../hooks/useDismiss'
import { AREAS, type Area } from '../types/goal'

interface Props {
  onBoard: boolean                         // 지금 보드를 보고 있다
  canAdd: boolean
  canGoal: boolean
  back: () => void                         // 안쪽 화면에서 보드로
  onGoal: (area: Area) => void
  onPhoto: () => void
  onText: (kind: 'paper' | 'hand') => void
}

// 로드맵의 오른쪽 위 메뉴 — 보드로 돌아가고, 보드에 목표와 사진, 글을 더한다
export function RoadmapMenu({ onBoard, canAdd, canGoal, back, onGoal, onPhoto, onText }: Props) {
  const [open, setOpen] = useState<'goal' | 'text' | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, !!open, () => setOpen(null))
  const lists: Record<'goal' | 'text', [string, () => void][]> = {
    goal: AREAS.map(a => [L.roadmap.area[a], () => onGoal(a)]),
    text: [[L.roadmap.sticker, () => onText('paper')], [L.roadmap.hand, () => onText('hand')]],
  }
  const opener = (kind: 'goal' | 'text', label: string, enabled: boolean) => (
    <div>
      <button disabled={!enabled} aria-expanded={open === kind} onClick={() => { back(); setOpen(open === kind ? null : kind) }}>{label}</button>
      {open === kind && (
        <div className="cal-range-pop cal-goal-list" role="dialog" aria-label={label}>
          {lists[kind].map(([name, onPick], i) => <button key={name} autoFocus={!i} onClick={() => { setOpen(null); onPick() }}>{name}</button>)}
        </div>
      )}
    </div>
  )
  return (
    <div ref={ref} className="cal-seg rm-menu" role="group" aria-label={L.roadmap.title}>
      <button className={onBoard ? 'active' : ''} aria-pressed={onBoard} onClick={back}>{L.roadmap.board}</button>
      {opener('goal', L.roadmap.newGoal, canGoal)}
      <button disabled={!canAdd} onClick={onPhoto}>{L.roadmap.photo}</button>
      {opener('text', L.roadmap.text, canAdd)}
    </div>
  )
}
