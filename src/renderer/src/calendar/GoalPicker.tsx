import { useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { Switch } from '../components/Switch'
import { useDismiss } from '../hooks/useDismiss'
import type { Goal } from '../types/goal'
import type { Todo } from '../types/todo'
import { goalOf, goalOfProject, inTier, projectsOf } from './roadmap'

interface Props {
  item: Todo
  goals: Goal[]
  onGoal: (id: string | undefined) => void
  onProjectGoal: (project: string, id: string | undefined) => void
}

// 일정이 닿을 로드맵 목표 고르기 — 막대의 깃발 버튼을 누르면 목표가 뜬다. 고른 것을 다시 누르면 뺀다.
// 확정한 코딩 작업이면 그 프로젝트의 작업을 모두 같은 목표로 이을 수 있다. 로드맵에 목표가 없으면 그리지 않는다
export function GoalPicker({ item, goals, onGoal, onProjectGoal }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))
  const tiers = (['now', 'years', 'life'] as const).map(tier => ({ tier, list: inTier(goals, tier) })).filter(t => t.list.length)
  if (!tiers.length) return null
  const goal = goalOf(item, goals)
  const projects = goal ? projectsOf(item) : []

  return (
    <div className="cal-range" ref={ref}>
      <button className={`cal-bar-btn cal-bar-text cal-goal-btn${goal || open ? ' active' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} title={goal?.text ?? L.roadmap.pick} aria-label={goal ? `${L.roadmap.name}: ${goal.text}` : L.roadmap.pick}>
        <Icon name="flag" size={14} />
        {/* 본문이 좁으면 아이콘만 (CalendarApp.css 의 @container) */}
        <span className="cal-goal-label">{goal?.text ?? L.roadmap.name}</span>
      </button>
      {open && (
        <div className="cal-range-pop cal-goal-pop" role="dialog" aria-label={L.roadmap.pick}>
          {tiers.map(({ tier, list }) => (
            <div key={tier} className="cal-goal-tier" role="group" aria-label={L.roadmap.tiers[tier]}>
              <span>{L.roadmap.tiers[tier]}</span>
              <div>
                {list.map(g => (
                  <button key={g.id} className={g === goal ? 'active' : ''} aria-pressed={g === goal} onClick={() => onGoal(g === goal ? undefined : g.id)}>
                    <span>{g.text}</span>
                    {g === goal && <Icon name="check" size={14} />}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {projects.map(p => (
            <div key={p} className="cal-goal-project">
              <span>{L.roadmap.byProject(p)}</span>
              <Switch label={L.roadmap.byProject(p)} checked={goalOfProject(goals, p) === goal} onChange={on => onProjectGoal(p, on ? goal!.id : undefined)} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
