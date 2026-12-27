import { useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { useDismiss } from '../hooks/useDismiss'
import type { Goal } from '../types/goal'
import type { Todo } from '../types/todo'
import { linkOf } from './roadmap'

interface Props {
  item: Todo
  goals: Goal[]
  onGoal: (link: string | undefined) => void
}

// 일정·할 일이 닿을 로드맵 목표 고르기 — 막대의 깃발 버튼을 누르면 목표가 뜬다. 고른 것을 다시 누르면 뺀다.
// 로드맵에 목표가 없으면 그리지 않는다
export function GoalPicker({ item, goals, onGoal }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))
  if (!goals.length) return null
  const goal = goals.find(g => linkOf(g) === item.goal)

  return (
    <div className="cal-range" ref={ref}>
      <button className={`cal-bar-btn cal-bar-text cal-goal-btn${goal || open ? ' active' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} title={goal?.name ?? L.roadmap.pick} aria-label={goal ? `${L.roadmap.goal}: ${goal.name}` : L.roadmap.pick}>
        <Icon name="flag" size={14} />
        {/* 본문이 좁으면 아이콘만 (CalendarApp.css 의 @container) */}
        <span className="cal-goal-label">{goal?.name ?? L.roadmap.goal}</span>
      </button>
      {open && (
        <div className="cal-range-pop cal-goal-pop" role="dialog" aria-label={L.roadmap.pick}>
          {goals.map(g => (
            <button key={g.id} className={g === goal ? 'active' : ''} aria-pressed={g === goal} onClick={() => onGoal(g === goal ? undefined : linkOf(g))}>
              <span>{g.name}</span>
              {g === goal && <Icon name="check" size={14} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
