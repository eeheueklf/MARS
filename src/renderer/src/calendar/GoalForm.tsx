import { useState } from 'react'
import { L } from '../i18n'
import { NumberField } from '../components/NumberField'
import { type Area, type Goal, type Plan, type PlanKind, type Roadmap } from '../types/goal'
import { CHECK_WEEK, firstDay, goalAt, monthStart, monthsOf, newPlan, nextStart, stairOf, weekMonth, weekOf } from './roadmap'
import { MonthMarks, StairBars, WeekMarks, areaVars } from './StairBars'
import { stepLabel } from './RoadmapPanel'

const KINDS: PlanKind[] = ['change', 'sum', 'date']
const NTH = [1, 2, 3, 4]

interface Props {
  map: Roadmap
  area: Area
  from?: string    // 앞의 목표가 끝난 뒤에 시작하는 다음 목표면 그 첫날
  week: number     // 지금 주
  today: string
  onLater: (text: string) => void
  onSave: (goal: Goal) => void
  onRemove: (goal: Goal) => void
  onClose: () => void
}

// 목표 하나를 적는 화면 — 종류를 고르고 숫자 몇 개를 넣으면 계단이 만들어진다. 저장하기 전에는 아무것도 바뀌지 않는다.
// 이름과 숫자, 이유만 먼저 보이고, 계단과 나머지는 자세히 를 열면 나온다
export function GoalForm({ map, area, from, week, today, onLater, onSave, onRemove, onClose }: Props) {
  const { start } = map
  const months = monthsOf(start)
  const saved = from ? undefined : goalAt(map, area, week)
  // 해 중간에 적은 새 목표는 이번 주부터 — 지나간 주를 못 한 것으로 세지 않게
  const [begin] = useState(() => from ?? (week > 1 ? firstDay(start, week) : undefined))
  const [goal, setGoal] = useState<Goal>(() => saved ?? {
    id: crypto.randomUUID(), area, name: '', plan: newPlan('sum', months[11], L.roadmap.defaultUnit), from: begin,
  })
  const [open, setOpen] = useState(false)
  const { plan } = goal
  const edit = (patch: Partial<Goal>) => setGoal({ ...goal, ...patch })
  // 숫자를 바꾸면 계단을 처음부터 다시 만든다 — 직접 고친 달과 기준은 버린다
  const setPlan = (next: Plan) => edit({ plan: next.kind === 'change' ? { ...next, steps: undefined, check: undefined } : next })
  const stair = stairOf(goal, start)
  const ready = !!goal.name.trim() && stair.steps.length > 0 && !(plan.kind === 'change' && plan.from === plan.to)

  const unit = plan.kind !== 'date' && (
    <input className="rm-word" value={plan.unit} maxLength={12} aria-label={L.roadmap.unit} placeholder={L.roadmap.unit} onChange={e => edit({ plan: { ...plan, unit: e.target.value } })} />
  )
  const number = (key: string, value: number, positive = false) => (
    <NumberField value={value} positive={positive} label={L.roadmap.field[key as keyof typeof L.roadmap.field]} onChange={v => { if (v !== null) setPlan({ ...plan, [key]: v } as Plan) }} />
  )
  // 앞선 목표가 있으면 그것이 끝난 다음부터 고를 수 있다
  const earlier = map.goals.filter(g => g.area === area && g.id !== goal.id && stairOf(g, start).first < stair.first)
  const floor = earlier.length ? nextStart(earlier, start) : undefined
  const monthOfDay = (day: string | undefined) => day ? weekMonth(start, day) : months[0]
  const since = monthOfDay(goal.from)
  const ends = months.filter(ym => ym >= since)
  const setSince = (ym: string) => {
    const known = [saved?.from, begin, floor].find(day => day && monthOfDay(day) === ym)
    edit({ from: known ?? (ym === months[0] ? undefined : monthStart(start, ym)), plan: plan.until < ym ? { ...plan, until: ym } : plan })
  }
  const until = (
    <select value={ends.includes(plan.until) ? plan.until : plan.until > months[11] ? months[11] : ends[0]} aria-label={L.roadmap.deadline} onChange={e => setPlan({ ...plan, until: e.target.value })}>
      {ends.map(ym => <option key={ym} value={ym}>{L.roadmap.monthEnd(Number(ym.slice(5)))}</option>)}
    </select>
  )
  const parts: Record<string, React.ReactNode> = {
    from: plan.kind === 'change' && number('from', plan.from),
    to: plan.kind === 'change' && number('to', plan.to),
    per: plan.kind === 'sum' && number('per', plan.per, true),
    unit,
    since: (
      <select value={since} aria-label={L.roadmap.since} onChange={e => setSince(e.target.value)}>
        {months.filter(ym => ym >= monthOfDay(floor)).map(ym => <option key={ym} value={ym}>{L.date.monthShort(Number(ym.slice(5)))}</option>)}
      </select>
    ),
    until,
    hold: plan.kind === 'change' && (
      <select value={plan.hold} aria-label={L.roadmap.holdLabel} onChange={e => setPlan({ ...plan, hold: Number(e.target.value) })}>
        {[0, 1, 2].map(n => <option key={n} value={n}>{L.roadmap.hold[n]}</option>)}
      </select>
    ),
    nth: plan.kind === 'date' && (
      <select value={plan.nth} aria-label={L.roadmap.nthLabel} onChange={e => setPlan({ ...plan, nth: Number(e.target.value) })}>
        {NTH.map(n => <option key={n} value={n}>{L.roadmap.nth[n - 1]}</option>)}
      </select>
    ),
    dow: plan.kind === 'date' && (
      <select value={plan.dow} aria-label={L.roadmap.weekday} onChange={e => setPlan({ ...plan, dow: Number(e.target.value) })}>
        {[1, 2, 3, 4, 5, 6, 0].map(d => <option key={d} value={d}>{L.date.weekdayLong(d)}</option>)}
      </select>
    ),
  }
  // 문장 속의 {이름} 자리에 고르는 칸을 끼운다 — 말의 차례가 언어마다 다르다
  const sentence = L.roadmap.sentence[plan.kind].split(/(\{\w+\}|\n)/).map((s, i) =>
    s === '\n' ? <br key={i} /> : s.startsWith('{') ? <span key={i}>{parts[s.slice(1, -1)]}</span> : s)

  const kinds = (
    <div className="cal-seg" role="group" aria-label={L.roadmap.kindLabel}>
      {KINDS.map(k => (
        <button key={k} className={k === plan.kind ? 'active' : ''} aria-pressed={k === plan.kind} title={L.roadmap.kind[k][1]} onClick={() => { if (k !== plan.kind) edit({ plan: newPlan(k, plan.until, L.roadmap.defaultUnit), log: undefined }) }}>{L.roadmap.kind[k][0]}</button>
      ))}
    </div>
  )
  const line = (key: 'why' | 'when' | 'then') => (
    <label>{L.roadmap[key]}<input value={goal[key] ?? ''} onChange={e => edit({ [key]: e.target.value || undefined })} /></label>
  )

  return (
    <div className="rm-form" style={areaVars(area)}>
      <h1><span className="rm-dot" />{L.roadmap.area[area]}{from && `, ${L.roadmap.nextGoal}`}</h1>
      <div className="rm-say">
        <input className="rm-goal-name" value={goal.name} autoFocus={!saved} placeholder={L.roadmap.namePlaceholder[area]} aria-label={L.roadmap.name} onChange={e => edit({ name: e.target.value })} />
        {!saved && kinds}
        <p>{sentence}</p>
      </div>
      <div className="rm-why">{line('why')}</div>

      {open && <>
        <div className="rm-why">{line('when')}{line('then')}</div>
        <section className="rm-card" aria-label={L.roadmap.stairs}>
          <div className="rm-plate rm-tall">
            <MonthMarks start={start} />
            <StairBars stairs={[stair]} rests={plan.kind !== 'date'} />
            <WeekMarks />
          </div>
          <div className="rm-steps">
            {stair.steps.map(s => (
              <label key={`${s.week}:${s.month ?? s.date ?? ''}`}>
                {stepLabel(s)}{s.hold && ` (${L.roadmap.holding})`}
                {plan.kind === 'change' && s.month && s !== stair.steps.at(-1)
                  ? <NumberField value={s.value} label={stepLabel(s)} onChange={v => {
                      const { [s.month!]: _, ...rest } = plan.steps ?? {}
                      edit({ plan: { ...plan, steps: v === null ? rest : { ...rest, [s.month!]: v } } })
                    }} />
                  : plan.kind !== 'date' && <b>{s.value}</b>}
              </label>
            ))}
            {stair.check && (
              <label className="rm-step-check">
                {L.roadmap.week(stair.check.week)} {L.roadmap.checkMark}
                {plan.kind === 'change'
                  ? <NumberField value={stair.check.value} label={L.roadmap.week(CHECK_WEEK)} onChange={v => edit({ plan: { ...plan, check: v ?? undefined } })} />
                  : <b>{L.roadmap.below(stair.check.value)}</b>}
              </label>
            )}
          </div>
        </section>
        <label className="rm-later">{L.roadmap.later}<input value={map.later ?? ''} placeholder={L.roadmap.laterHint} onChange={e => onLater(e.target.value)} /></label>
        {saved && <div className="rm-form-end">
          {kinds}
          {goal.ended
            ? <button className="rm-soft-btn rm-push" onClick={() => edit({ ended: undefined })}>{L.roadmap.reopen}</button>
            : today >= (goal.from ?? start) && weekOf(start, today) <= stair.last && <button className="rm-soft-btn rm-push" onClick={() => edit({ ended: today })}>{L.roadmap.achieve}</button>}
          <button className="rm-soft-btn" onClick={() => onRemove(saved)}>{L.roadmap.removeGoal}</button>
        </div>}
      </>}

      <div className="rm-form-end">
        <button className="rm-more" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? L.roadmap.less : L.roadmap.more}</button>
        <button className="rm-soft-btn rm-push" onClick={onClose}>{L.roadmap.cancel}</button>
        <button className="rm-main-btn" disabled={!ready} onClick={() => onSave({ ...goal, name: goal.name.trim() })}>{saved ? L.roadmap.save : L.roadmap.put}</button>
      </div>
    </div>
  )
}
