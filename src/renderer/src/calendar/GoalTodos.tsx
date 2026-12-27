import { useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { NumberField } from '../components/NumberField'
import type { Goal } from '../types/goal'
import type { useTodos } from '../hooks/useTodos'
import { makeRepeat, repeatOf, weekdaysOf } from '../hooks/todoOps'
import { useWeekStart } from '../hooks/useSettings'
import { formatShortDate } from '../utils/date'
import { repeatLabel, weekdayHeads } from './model'
import { linkOf } from './roadmap'
import { areaVars } from './StairBars'

interface Props {
  goals: Goal[]
  todos: ReturnType<typeof useTodos>
  from: string   // 새로 만드는 할 일이 시작하는 날
  today: string
}

// 목표를 위해 하는 할 일 — 있는 것을 잇거나, 요일을 골라 새로 만든다. 여기서 만든 것은 할 일 목록에도 나온다
export function GoalTodos({ goals, todos, from, today }: Props) {
  return (
    <div className="rm-links">
      {goals.filter(g => g.plan.kind !== 'date').map(g => <OneGoal key={g.id} goal={g} todos={todos} from={from} today={today} />)}
    </div>
  )
}

function OneGoal({ goal, todos, from, today }: Omit<Props, 'goals'> & { goal: Goal }) {
  const { allTodos } = todos
  const link = linkOf(goal)
  const counts = goal.plan.kind === 'sum'
  const live = allTodos.filter(t => t.kind !== 'event' && !t.parentId && !repeatOf(t)?.ended && (t.repeat || (!!t.date && t.date >= today && !t.done)))
  const linked = live.filter(t => t.goal === link)
  const free = live.filter(t => !t.goal)
  const [text, setText] = useState('')
  const [days, setDays] = useState<number[]>([])
  const [amount, setAmount] = useState<number>()

  const add = () => {
    if (!text.trim() || !days.length) return
    todos.addTodo(text.trim(), { repeat: makeRepeat('week', from, { days }), goal: link, amount })
    setText('')
    setDays([])
    setAmount(undefined)
  }
  const each = (value: number | undefined, onChange: (v: number | null) => void) => counts && (
    <label className="rm-each">{L.roadmap.each}<NumberField value={value} label={L.roadmap.each} positive onChange={onChange} />{goal.plan.kind === 'sum' && goal.plan.unit}</label>
  )

  return (
    <div className="rm-link" style={areaVars(goal.area)}>
      <h3><span className="rm-dot" />{goal.name}</h3>
      {linked.map(t => {
        const rule = repeatOf(t)
        return (
          <div key={t.id} className="rm-link-row">
            <span>{t.text}</span>
            <small>{rule ? repeatLabel(rule.every, rule.every === 'week' ? weekdaysOf(rule) : undefined) : formatShortDate(t.date!)}</small>
            {each(t.amount ?? 1, v => todos.patchTodo(t.id, { amount: v ?? undefined }))}
            <button className="cal-icon-btn" onClick={() => todos.patchTodo(t.id, { goal: undefined, amount: undefined })} title={L.roadmap.unlink} aria-label={`${t.text} ${L.roadmap.unlink}`}><Icon name="close" size={14} /></button>
          </div>
        )
      })}
      {free.length > 0 && (
        <select className="rm-select" value="" aria-label={L.roadmap.linkExisting} onChange={e => todos.patchTodo(e.target.value, { goal: link })}>
          <option value="" disabled>{L.roadmap.linkExisting}</option>
          {free.map(t => <option key={t.id} value={t.id}>{t.text}</option>)}
        </select>
      )}
      <form className="rm-link-new" onSubmit={e => { e.preventDefault(); add() }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder={L.roadmap.newTodo} aria-label={L.roadmap.newTodo} />
        <span className="rm-days">
          {weekdayHeads(useWeekStart()).map(({ dow, label }) => (
            <button key={dow} type="button" aria-pressed={days.includes(dow)} onClick={() => setDays(days.includes(dow) ? days.filter(d => d !== dow) : [...days, dow])}>{label}</button>
          ))}
        </span>
        {each(amount ?? 1, v => setAmount(v ?? undefined))}
        <button className="rm-soft-btn" disabled={!text.trim() || !days.length}>{L.roadmap.addTodo}</button>
      </form>
    </div>
  )
}
