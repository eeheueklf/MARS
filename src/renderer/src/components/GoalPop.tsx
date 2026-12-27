import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../i18n'
import { Icon } from './Icon'
import { NumberField } from './NumberField'
import { useBeside } from '../hooks/useBeside'
import { useDismiss } from '../hooks/useDismiss'
import { linkOf } from '../calendar/roadmap'
import type { Goal } from '../types/goal'

export interface GoalLink { goal?: string; amount?: number }

interface ChoicesProps {
  goals: Goal[]
  link: GoalLink
  countable: boolean   // 끝낼 때마다 숫자가 오르나 — 일정은 오르지 않는다
  onChange: (link: GoalLink) => void
}

// 이을 목표 고르기 — 고른 것을 다시 누르면 뺀다. 횟수를 쌓는 목표면 한 번에 오를 숫자도 적는다
export function GoalChoices({ goals, link, countable, onChange }: ChoicesProps) {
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

// 깃발 버튼 — 이은 목표가 있으면 그 색으로
export function GoalButton({ className, size, goals, link, open, onClick }: {
  className: string
  size: number
  goals: Goal[]
  link: GoalLink
  open: boolean
  onClick: (opener: HTMLElement) => void
}) {
  const goal = goals.find(g => linkOf(g) === link.goal)
  const label = goal ? `${L.roadmap.goal}: ${goal.name}` : L.roadmap.pick
  return (
    <button
      className={`${className}${goal ? ' linked' : ''}`}
      style={goal && { color: `var(--goal-${goal.area})` }}
      onClick={e => onClick(e.currentTarget)}
      aria-expanded={open}
      title={label}
      aria-label={label}
    ><Icon name="flag" size={size} /></button>
  )
}

// 할 일 목록에서 여는 것 — 깃발 버튼 옆에 뜬다
export function GoalPop({ opener, onClose, ...choices }: ChoicesProps & { opener: HTMLElement; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, true, onClose, opener)
  useBeside(ref, opener)
  return createPortal(
    <div ref={ref} className="todo-repeat-pop cal-goal-list" role="dialog" aria-label={L.roadmap.pick}><GoalChoices {...choices} /></div>,
    document.body,
  )
}
