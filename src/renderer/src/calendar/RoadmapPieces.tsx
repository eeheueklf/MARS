import { CSSProperties, KeyboardEvent, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { Goal, PieceKind } from '../types/goal'
import type { Roadmap } from '../hooks/useRoadmap'
import { VIEW_ONLY } from '../hooks/useRecords'
import { type Todo, markColor } from '../types/todo'
import { formatShortDate } from '../utils/date'
import { GoalChart, withUnit } from './GoalChart'
import { timeSpan } from './model'
import { type Linked, current, readNumber, share, stepsOf } from './roadmap'

// 판에 놓는 목표의 조각들 — 목표(숫자와 단계), 이번 주에 이어진 일정, 그래프

interface FieldProps {
  value: string
  onSave: (text: string) => void
  className: string
  label: string
  placeholder?: string
  title?: string
  numeric?: boolean
  fresh?: boolean  // 방금 만든 것 — 바로 이름을 쓰게
}

// 그 자리에서 고치는 칸 — 떠나거나 Enter 를 누르면 저장하고, Esc 면 버린다.
// 쓰는 동안에는 저장하지 않는다: 32 를 적다가 3 이 기록으로 남지 않게
function Field({ value, onSave, className, label, placeholder, title, numeric, fresh }: FieldProps) {
  const [text, setText] = useState<string | null>(null)  // 쓰는 중인 글 (아니면 null)
  const drop = useRef(false)
  const shown = text ?? value
  const save = () => {
    if (text !== null && text !== value && !drop.current) onSave(text)
    drop.current = false
    setText(null)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') drop.current = true
    if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
  }
  return (
    <input
      className={`${className}${shown ? '' : ' empty'}`}
      value={shown}
      onChange={e => setText(e.target.value)}
      onBlur={save}
      onKeyDown={onKeyDown}
      readOnly={VIEW_ONLY}
      aria-label={label}
      title={title ?? (numeric ? undefined : shown || undefined)}
      placeholder={VIEW_ONLY ? undefined : placeholder}
      autoFocus={fresh}
      onFocus={fresh ? e => e.currentTarget.select() : undefined}
      inputMode={numeric ? 'decimal' : undefined}
    />
  )
}

const show = (n: number | undefined) => n === undefined ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 6 })

const weekTime = (linked: Linked) => linked.minutes ? L.date.duration(linked.minutes) : ''

interface GoalPieceProps {
  goal: Goal
  roadmap: Roadmap
  linked?: Linked
  fresh: boolean
  shown: (kind: PieceKind) => boolean     // 이 목표의 조각이 판에 있나
  onToggle: (kind: PieceKind) => void
}

// 목표 — 이름과 숫자를 그 자리에서 고치고, 이번 주에 쓴 시간(행동)과 숫자가 닿은 단계(결과)를 함께 본다
export function GoalPiece({ goal: g, roadmap, linked, fresh, shown, onToggle }: GoalPieceProps) {
  const saveNumber = (text: string, save: (n: number | null) => void) => {
    const n = readNumber(text)
    if (n !== undefined) save(n)
  }
  const saveName = (t: string) => { if (t.trim()) roadmap.update(g.id, { text: t.trim() }) }
  if (g.tier === 'direction') return <Field className="rm-name rm-direction" value={g.text} onSave={saveName} label={L.roadmap.direction} />
  return (
    <>
      <Field className="rm-name" value={g.text} onSave={saveName} label={L.roadmap.name} fresh={fresh} />
      <div className="rm-numbers">
        <Field numeric className="rm-number rm-current" value={show(current(g))} onSave={t => saveNumber(t, n => roadmap.setCurrent(g.id, n))} label={L.roadmap.current} title={VIEW_ONLY ? undefined : L.roadmap.currentHint} />
        <span aria-hidden="true">/</span>
        <Field numeric className="rm-number" value={show(g.target)} onSave={t => saveNumber(t, n => roadmap.update(g.id, { target: n ?? undefined }))} label={L.roadmap.target} title={L.roadmap.target} />
        <Field className="rm-unit" value={g.unit ?? ''} onSave={t => roadmap.update(g.id, { unit: t.trim() || undefined })} label={L.roadmap.unit} placeholder={L.roadmap.unit} />
      </div>
      {linked && <p className="rm-did">{weekTime(linked) ? L.roadmap.did(weekTime(linked)) : L.roadmap.week(linked.items.length, '')}</p>}
      <Steps goal={g} />
      {!VIEW_ONLY && (
        <div className="rm-more">
          <button aria-pressed={shown('week')} onClick={() => onToggle('week')}>{L.roadmap.weekPiece}</button>
          <button aria-pressed={shown('graph')} onClick={() => onToggle('graph')}>{L.roadmap.graphPiece}</button>
        </div>
      )}
    </>
  )
}

// 이번 주에 이어진 일정. 목표가 없으면 어느 목표에도 닿지 않은 것들
export function WeekPiece({ goal, linked, onOpenItem }: { goal?: Goal; linked?: Linked; onOpenItem: (t: Todo) => void }) {
  return (
    <>
      <h2>{goal?.text ?? L.roadmap.noGoal}</h2>
      <p className="rm-week">{linked ? L.roadmap.week(linked.items.length, weekTime(linked)) : L.roadmap.noWeek}</p>
      {linked && <Items linked={linked} onOpenItem={onOpenItem} />}
    </>
  )
}

export function GraphPiece({ goal, today }: { goal: Goal; today: string }) {
  return (
    <>
      <h2>{goal.text}</h2>
      {share(goal) === null ? <p className="rm-week">{L.roadmap.noGraph}</p> : <GoalChart goal={goal} today={today} />}
    </>
  )
}

// 목표까지의 단계 — 실제 숫자가 닿아야 열리고, 닿은 날이 남는다
function Steps({ goal: g }: { goal: Goal }) {
  const steps = stepsOf(g)
  const next = steps.findIndex(s => !s.done)
  const now = current(g)
  if (!steps.length) return <p className="rm-steps-empty">{L.roadmap.noSteps}</p>
  return (
    <ol className="rm-steps">
      {steps.map((s, i) => (
        <li key={s.at} className={s.done ? 'done' : i === next ? 'next' : ''}>
          <span className="rm-link"><i style={{ width: `${s.done ? 100 : i === next ? s.part * 100 : 0}%` }} /></span>
          <span className="rm-step">{s.done && <Icon name="check" size={12} />}{withUnit(g, s.at)}</span>
          <small>{s.date ? L.date.monthDay(new Date(s.date + 'T00:00:00')) : i === next && now !== undefined ? L.roadmap.left(withUnit(g, Number(Math.abs(s.at - now).toPrecision(6)))) : ''}</small>
        </li>
      ))}
    </ol>
  )
}

const lengthOf = (t: Todo): string => {
  if (!t.start) return t.kind === 'event' ? L.common.allDay : L.roadmap.todo
  const span = timeSpan({ start: t.start, end: t.end })
  return L.date.duration(span.end - span.start)
}

// 이번 주에 이어진 일정 — 누르면 달력의 그 일정으로 간다
function Items({ linked, onOpenItem }: { linked: Linked; onOpenItem: (t: Todo) => void }) {
  return (
    <ul className="rm-items">
      {linked.items.map(t => (
        <li key={t.id}>
          <button style={{ '--ev': markColor(t) } as CSSProperties} onClick={() => onOpenItem(t)} title={`${t.text} · ${formatShortDate(t.date!)}`}>
            <span className="cal-agenda-dot" />
            <span className="rm-item-name">{t.text}</span>
            <span>{L.date.monthDay(new Date(t.date! + 'T00:00:00'))}</span>
            <span>{lengthOf(t)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
