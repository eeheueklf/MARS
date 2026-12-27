import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { NumberField } from '../components/NumberField'
import { useDismiss } from '../hooks/useDismiss'
import { type Area, type Goal, type Plan, type PlanKind, type Roadmap } from '../types/goal'
import type { Todo } from '../types/todo'
import { firstDay, goalAt, monthStart, monthsOf, newPlan, nextStart, stairOf, weekMonth, weekOf } from './roadmap'
import { areaVars } from './StairBars'
import { type Slot, goalSpan, sameSlot, slotOf } from './goalEvents'
import { SlotFields, slotLabel } from './SlotFields'

const KINDS = ['sum', 'change'] as const
const NTH = [1, 2, 3, 4]

interface Props {
  map: Roadmap
  area: Area
  from?: string    // 앞의 목표가 끝난 뒤에 시작하는 다음 목표면 그 첫날
  week: number     // 지금 주
  opener: Element | null  // 옆에 붙은 입체 아이콘 — 눌러도 닫히지 않는다
  today: string
  records: Todo[]  // 달력에 넣은 일정을 여기서 찾는다
  onSave: (goal: Goal, slot: Slot | null) => void
  onRemove: (goal: Goal) => void
  onClose: () => void
}

// 날을 정하지 않은 매달 목표는 달력에 넣을 날이 없다. 매주 하는 것은 요일을 골라야 넣는다
const canPlace = (plan: Plan) => !(plan.kind === 'sum' && plan.monthly)
const usable = (plan: Plan, slot: Slot | null): Slot | null =>
  !slot || !canPlace(plan) ? null : plan.kind === 'date' ? { ...slot, days: [] } : slot.days.length ? slot : null

// 목표 하나를 적는 쪽지 — 보드의 입체 아이콘 옆에 붙는다. 이름만 적어도 된다. 얼마나 언제까지 할지는 한 줄로 보이고, 누르면 고치는 칸이 된다.
// 바깥을 누르거나 Enter 를 누르면 저장하고, Esc 를 누르면 그만둔다
// 예시는 쪽지를 열 때마다 다음 것이 보인다
let lastTip = Math.floor(Math.random() * 10)

export function GoalNote({ map, area, from, week, opener, today, records, onSave, onRemove, onClose }: Props) {
  const { start } = map
  const months = monthsOf(start)
  const saved = from ? undefined : goalAt(map, area, week)
  // 해 중간에 적은 새 목표는 이번 주부터 — 지나간 주를 못 한 것으로 세지 않게
  const [begin] = useState(() => from ?? (week > 1 ? firstDay(start, week) : undefined))
  const [goal, setGoal] = useState<Goal>(() => saved ?? {
    id: crypto.randomUUID(), area, name: '', plan: newPlan('sum', months[11], L.roadmap.defaultUnit), from: begin,
  })
  const [open, setOpen] = useState(false)
  const [placed] = useState(() => saved ? slotOf(records, goalSpan(saved, start), today) : null)  // 지금 달력에 있는 때
  const [slot, setSlot] = useState(placed)
  const [slotOpen, setSlotOpen] = useState(false)
  const [tip] = useState(lastTip)
  useEffect(() => {
    const t = setTimeout(() => { lastTip++ })  // 개발 앱은 effect 를 두 번 불러서, 바로 올리면 하나씩 건너뛴다
    return () => clearTimeout(t)
  }, [])
  const { plan } = goal
  const steady = plan.kind !== 'change'
  // 숫자 칸은 바깥을 누르는 순간에 값을 넣는다 — 바로 이어서 저장할 때 그 값이 빠지지 않게 여기에도 둔다
  const latest = useRef(goal)
  const latestSlot = useRef(slot)
  const editSlot = (next: Slot | null) => {
    latestSlot.current = next
    setSlot(next)
  }
  const edit = (patch: Partial<Goal>) => {
    latest.current = { ...latest.current, ...patch }
    setGoal(latest.current)
  }
  const finish = () => {
    const next = { ...latest.current, name: latest.current.name.trim() || saved?.name || '' }
    const when = usable(next.plan, latestSlot.current)
    if (next.name && (JSON.stringify(next) !== JSON.stringify(saved) || !sameSlot(when, placed))) onSave(next, when)
    else onClose()
  }
  const finishRef = useRef(finish)
  finishRef.current = finish
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, true, () => finishRef.current(), opener)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return
      onClose()
      e.stopPropagation()
    }
    document.addEventListener('keydown', onKey, true)  // useDismiss 가 저장하기 전에 듣는다
    return () => document.removeEventListener('keydown', onKey, true)
  }, [])
  // 숫자를 바꾸면 계단을 처음부터 다시 만든다 — 직접 고친 달과 기준은 버린다
  const setPlan = (next: Plan) => edit({ plan: next.kind === 'change' ? { ...next, steps: undefined, check: undefined } : next })
  const stair = stairOf(goal, start)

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
  const lastMonth = ends.includes(plan.until) ? plan.until : plan.until > months[11] ? months[11] : ends[0]
  const until = (
    <select value={lastMonth} aria-label={L.roadmap.deadline} onChange={e => setPlan({ ...plan, until: e.target.value })}>
      {ends.map(ym => <option key={ym} value={ym}>{L.date.monthShort(Number(ym.slice(5)))}</option>)}
    </select>
  )
  const parts: Record<string, React.ReactNode> = {
    from: plan.kind === 'change' && number('from', plan.from),
    to: plan.kind === 'change' && number('to', plan.to),
    every: steady && (
      <select value={plan.kind === 'date' || plan.monthly ? 'month' : 'week'} aria-label={L.roadmap.everyLabel} onChange={e => setMonthly(e.target.value === 'month' ? true : undefined)}>
        <option value="week">{L.roadmap.every.week}</option>
        <option value="month">{L.roadmap.every.month}</option>
      </select>
    ),
    per: plan.kind === 'sum' && number('per', plan.per, true),
    unit: plan.kind !== 'date' && plan.unit && ` ${plan.unit}`,
    since: (
      <select value={since} aria-label={L.roadmap.since} onChange={e => setSince(e.target.value)}>
        {months.filter(ym => ym >= monthOfDay(floor)).map(ym => <option key={ym} value={ym}>{L.date.monthShort(Number(ym.slice(5)))}</option>)}
      </select>
    ),
    until,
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
  const sentence = L.roadmap.sentence[plan.kind].split(/(\{\w+\})/).map((s, i) =>
    s.startsWith('{') ? <span key={i}>{parts[s.slice(1, -1)]}</span> : s)

  // 다른 방법을 골랐다가 돌아오면 저장해 둔 숫자를 되살린다
  const setKind = (kind: PlanKind) => edit(kind === saved?.plan.kind
    ? { plan: saved.plan, log: saved.log }
    : { plan: newPlan(kind, plan.until, L.roadmap.defaultUnit), log: undefined })
  const setMonthly = (monthly?: true) => edit(plan.kind === 'sum'
    ? { plan: { ...plan, monthly } }
    : { plan: { ...newPlan('sum', plan.until, L.roadmap.defaultUnit), per: monthly ? 1 : 3, monthly } as Plan, log: undefined })

  const shownSlot = usable(plan, slot)
  const end = L.date.monthShort(Number(lastMonth.slice(5)))
  const summary = plan.kind === 'change' ? L.roadmap.summary.change(plan.from, plan.to, plan.unit, end)
    : plan.kind === 'sum' ? L.roadmap.summary.sum(plan.per, plan.unit, end, plan.monthly)
      : L.roadmap.summary.date(L.roadmap.nth[plan.nth - 1], L.date.weekdayLong(plan.dow), end)

  return (
    <div ref={ref} className="rm-note" style={areaVars(area)} role="dialog" aria-label={L.roadmap.writeGoal}>
      <small><span className="rm-dot" />{L.roadmap.area[area]}{from && `, ${L.roadmap.nextGoal}`}</small>
      <textarea
        value={goal.name} rows={1} autoFocus placeholder={L.roadmap.nameExamples[area][tip % L.roadmap.nameExamples[area].length]} aria-label={L.roadmap.name}
        onFocus={e => e.currentTarget.setSelectionRange(goal.name.length, goal.name.length)}
        onChange={e => edit({ name: e.target.value.replace(/\n/g, ' ') })}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); finish() } }}
      />
      {open ? (
        <div className="rm-plan">
          <div className="rm-kinds" role="group" aria-label={L.roadmap.kindLabel}>
            {KINDS.map(k => {
              const on = steady === (k === 'sum')
              return <button key={k} aria-pressed={on} onClick={() => { if (!on) setKind(k === 'sum' && saved?.plan.kind === 'date' ? 'date' : k) }}><span>{L.roadmap.kind[k]}</span><small>{L.roadmap.examples[k][tip % L.roadmap.examples[k].length]}</small></button>
            })}
          </div>
          <p>{sentence}</p>
          {plan.kind === 'date' && <button className="rm-day" onClick={() => setMonthly(true)}>{L.roadmap.anyDay}</button>}
          {plan.kind === 'sum' && plan.monthly && <button className="rm-day" onClick={() => setKind('date')}>{L.roadmap.pickDay}</button>}
        </div>
      ) : <button className="rm-summary" onClick={() => setOpen(true)} aria-expanded={false} title={L.roadmap.editPlan}>{summary}</button>}
      {canPlace(plan) && goalSpan(goal, start).until >= today && (slotOpen
        ? <SlotFields slot={slot} pick={plan.kind === 'date' ? 'none' : 'many'} onChange={next => { editSlot(next); if (!next) setSlotOpen(false) }} />
        : <button className="rm-day" aria-expanded={false} onClick={() => { if (!slot && plan.kind === 'date') editSlot({ days: [] }); setSlotOpen(true) }}>
            {shownSlot ? L.roadmap.inCalendar(slotLabel(shownSlot)) : L.roadmap.putInCalendar}
          </button>)}
      {saved && (
        <div className="rm-note-end">
          {goal.ended
            ? <button onClick={() => { edit({ ended: undefined }); finish() }}>{L.roadmap.reopen}</button>
            : today >= (goal.from ?? start) && weekOf(start, today) <= stair.last && <button onClick={() => { edit({ ended: today }); finish() }}>{L.roadmap.achieve}</button>}
          <button onClick={() => onRemove(saved)}>{L.roadmap.removeGoal}</button>
        </div>
      )}
    </div>
  )
}
