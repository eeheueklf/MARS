import { useState } from 'react'
import { L } from '../i18n'
import { NumberField } from '../components/NumberField'
import { AREAS, type Area, type Goal, type Plan, type PlanKind, type Roadmap } from '../types/goal'
import { CHECK_WEEK, goalAt, monthsOf, newPlan, stairOf, weekOf } from './roadmap'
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
  onSave: (goals: Goal[]) => void
  onRemove: (goal: Goal) => void
  onClose: () => void
}

// 목표 하나를 적는 화면 — 종류를 고르고 숫자 몇 개를 넣으면 계단이 만들어진다. 저장하기 전에는 아무것도 바뀌지 않는다
export function GoalForm({ map, area: first, from, week, today, onLater, onSave, onRemove, onClose }: Props) {
  const { start } = map
  const months = monthsOf(start)
  const [area, setArea] = useState(first)
  const [drafts, setDrafts] = useState<Partial<Record<Area, Goal>>>({})
  const saved = from && area === first ? undefined : goalAt(map, area, week)
  const [fresh] = useState(() => Object.fromEntries(AREAS.map(a => [a, crypto.randomUUID()])) as Record<Area, string>)
  const goal: Goal = drafts[area] ?? saved ?? {
    id: fresh[area], area, name: '', plan: newPlan('sum', months[11], L.roadmap.defaultUnit), ...(from && area === first ? { from } : {}),
  }
  const { plan } = goal
  const edit = (patch: Partial<Goal>) => setDrafts({ ...drafts, [area]: { ...goal, ...patch } })
  // 숫자를 바꾸면 계단을 처음부터 다시 만든다 — 직접 고친 달과 기준은 버린다
  const setPlan = (next: Plan) => edit({ plan: next.kind === 'change' ? { ...next, steps: undefined, check: undefined } : next })
  const stair = stairOf(goal, start)
  const ready = (g: Goal) => !!g.name.trim() && stairOf(g, start).steps.length > 0 && !(g.plan.kind === 'change' && g.plan.from === g.plan.to)
  // 갈래를 옮겨 다니며 적은 것을 한 번에 저장한다 — 덜 적은 다른 갈래는 빼고
  const save = () => onSave([...Object.values(drafts).filter(g => g.area !== area && ready(g)), goal].map(g => ({ ...g, name: g.name.trim() })))

  const unit = plan.kind !== 'date' && (
    <input className="rm-word" value={plan.unit} maxLength={12} aria-label={L.roadmap.unit} placeholder={L.roadmap.unit} onChange={e => edit({ plan: { ...plan, unit: e.target.value } })} />
  )
  const number = (key: string, value: number, positive = false) => (
    <NumberField value={value} positive={positive} label={L.roadmap.field[key as keyof typeof L.roadmap.field]} onChange={v => { if (v !== null) setPlan({ ...plan, [key]: v } as Plan) }} />
  )
  const starts = months.findIndex((_, i) => i === 11 || months[i + 1] > (goal.from ?? start).slice(0, 7))
  const ends = months.slice(starts)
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

  return (
    <div className="rm-form" style={areaVars(area)}>
      <div className="rm-form-top">
        <div>
          <h2>{saved ? L.roadmap.editGoal : from && area === first ? L.roadmap.nextGoal : L.roadmap.newGoal}</h2>
          <div className="cal-seg rm-areas" role="group" aria-label={L.roadmap.goal}>
            {AREAS.map(a => <button key={a} className={a === area ? 'active' : ''} aria-pressed={a === area} onClick={() => setArea(a)}>{L.roadmap.area[a]}</button>)}
          </div>
        </div>
        <label className="rm-later">{L.roadmap.later}<input value={map.later ?? ''} placeholder={L.roadmap.laterHint} onChange={e => onLater(e.target.value)} /></label>
      </div>

      <div className="rm-form-body">
        <div className="rm-kinds" role="group" aria-label={L.roadmap.kindLabel}>
          {KINDS.map(k => (
            <button key={k} className={k === plan.kind ? 'active' : ''} aria-pressed={k === plan.kind} onClick={() => { if (k !== plan.kind) edit({ plan: newPlan(k, plan.until, L.roadmap.defaultUnit), log: undefined }) }}>
              <KindMark kind={k} /><b>{L.roadmap.kind[k][0]}</b><span>{L.roadmap.kind[k][1]}</span>
            </button>
          ))}
        </div>
        <div className="rm-say">
          <input className="rm-goal-name" value={goal.name} autoFocus={!saved} placeholder={L.roadmap.namePlaceholder[area]} aria-label={L.roadmap.name} onChange={e => edit({ name: e.target.value })} />
          <p>{sentence}</p>
        </div>
      </div>

      <section className="rm-card">
        <div className="rm-card-head"><p><b>{L.roadmap.stairs}</b> <span>{L.roadmap.stairsHint}</span></p></div>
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

      <div className="rm-why">
        <label>{L.roadmap.why}<input value={goal.why ?? ''} onChange={e => edit({ why: e.target.value || undefined })} /></label>
        <label>{L.roadmap.when}<input value={goal.when ?? ''} onChange={e => edit({ when: e.target.value || undefined })} /></label>
        <label>{L.roadmap.then}<input value={goal.then ?? ''} onChange={e => edit({ then: e.target.value || undefined })} /></label>
      </div>

      <div className="rm-form-end">
        {saved && <>
          <button className="rm-soft-btn" onClick={() => onRemove(saved)}>{L.roadmap.removeGoal}</button>
          {goal.ended
            ? <button className="rm-soft-btn" onClick={() => edit({ ended: undefined })}>{L.roadmap.reopen}</button>
            : today >= (goal.from ?? start) && weekOf(start, today) <= stair.last && <button className="rm-soft-btn" onClick={() => edit({ ended: today })}>{L.roadmap.achieve}</button>}
        </>}
        <button className="rm-soft-btn rm-push" onClick={onClose}>{L.roadmap.cancel}</button>
        <button className="rm-main-btn" disabled={!ready(goal)} onClick={save}>{saved ? L.roadmap.save : L.roadmap.put}</button>
      </div>
    </div>
  )
}

function KindMark({ kind }: { kind: PlanKind }) {
  return (
    <svg width="44" height="30" aria-hidden="true">
      {[0, 1, 2, 3, 4].map(i => kind === 'date'
        ? i % 2 === 0 && <circle key={i} cx={6 + i * 8} cy="15" r="5" />
        : <rect key={i} x={i * 9} y={kind === 'change' ? 2 + i * 5 : 22 - i * 5} width="7" height={kind === 'change' ? 28 - i * 5 : 8 + i * 5} rx="2" />)}
    </svg>
  )
}
