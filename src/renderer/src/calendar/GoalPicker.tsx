import { useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { NumberField } from '../components/NumberField'
import { useDismiss } from '../hooks/useDismiss'
import type { Goal } from '../types/goal'
import type { Todo } from '../types/todo'
import { linkOf } from './roadmap'

export interface GoalLink { goal?: string; amount?: number }

interface ChoicesProps {
  goals: Goal[]
  link: GoalLink
  countable: boolean   // 끝낼 때마다 숫자가 오르나 — 일정은 오르지 않는다
  onChange: (link: GoalLink) => void
}

// 이을 목표 고르기 — 고른 것을 다시 누르면 뺀다. 횟수를 쌓는 목표면 한 번에 오를 숫자도 적는다
function GoalChoices({ goals, link, countable, onChange }: ChoicesProps) {
  return <>
    {goals.map(g => {
      const picked = linkOf(g) === link.goal
      return (
        <div key={g.id}>
          <button className={picked ? 'active' : ''} aria-pressed={picked} onClick={() => onChange(picked ? {} : { goal: linkOf(g) })}>
            <span>{g.name}</span>
            {picked && <Icon name="check" size={14} />}
          </button>
          {picked && countable && g.plan.kind === 'sum' && (
            <label className="cal-goal-each">{L.roadmap.each}<NumberField value={link.amount ?? 1} label={L.roadmap.each} positive onChange={v => onChange({ goal: link.goal, amount: v ?? undefined })} />{g.plan.unit}</label>
          )}
        </div>
      )
    })}
  </>
}

interface Props {
  item: Todo
  goals: Goal[]
  onGoal: (link: GoalLink) => void
}

// 일정·할 일이 닿을 로드맵 목표 고르기 — 막대의 깃발 버튼을 누르면 목표가 뜬다.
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
        <div className="cal-range-pop cal-goal-pop cal-goal-list" role="dialog" aria-label={L.roadmap.pick}>
          <GoalChoices goals={goals} link={item} countable={item.kind !== 'event'} onChange={onGoal} />
        </div>
      )}
    </div>
  )
}
