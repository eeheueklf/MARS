import { CSSProperties, KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { Goal, Tier } from '../types/goal'
import type { useRoadmap } from '../hooks/useRoadmap'
import type { Deleted } from '../hooks/useUndo'
import { VIEW_ONLY } from '../hooks/useRecords'
import { useWeekStart } from '../hooks/useSettings'
import { type Todo, markColor } from '../types/todo'
import { expandRepeats } from '../../../shared/repeat'
import { addDays, formatShortDate, weekStartStr } from '../utils/date'
import { GoalChart } from './GoalChart'
import { timeSpan } from './model'
import { type Linked, MAX, current, inTier, linkedItems, readNumber, share } from './roadmap'

interface FieldProps {
  value: string
  onSave: (text: string) => void
  className: string
  label: string
  placeholder?: string
  title?: string
  numeric?: boolean
}

// 그 자리에서 고치는 칸 — 떠나거나 Enter 를 누르면 저장하고, Esc 면 버린다.
// 쓰는 동안에는 저장하지 않는다: 32 를 적다가 3 이 기록으로 남지 않게
function Field({ value, onSave, className, label, placeholder, title, numeric }: FieldProps) {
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
      title={title}
      placeholder={VIEW_ONLY ? undefined : placeholder}
      inputMode={numeric ? 'decimal' : undefined}
    />
  )
}

const show = (n: number | undefined) => n === undefined ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 6 })

interface Props {
  roadmap: ReturnType<typeof useRoadmap>
  records: Todo[]
  today: string
  onOpenItem: (t: Todo) => void  // 달력에서 그 일정으로
  onDeleted: (deleted: Deleted | null) => void
  onClose: () => void
}

// 본문 자리에 여는 로드맵 — 설정·노트처럼 달력을 잠시 대신한다. 방향 문장 아래에 평생, 3년, 지금 목표를 차례로 놓고,
// 맨 아래에 어느 목표에도 닿지 않은 이번 주 일정을 모은다
export function RoadmapPage({ roadmap, records, today, onOpenItem, onDeleted, onClose }: Props) {
  const { goals } = roadmap
  const closeRef = useRef<HTMLButtonElement>(null)
  // 키보드로 열어도 바로 로드맵에서 이어 가게
  useEffect(() => closeRef.current?.focus(), [])
  const weekStart = useWeekStart()
  const week = useMemo(() => {
    const from = weekStartStr(today)
    const to = addDays(from, 6)
    return linkedItems(expandRepeats(records, from, to), goals, from, to)
  }, [records, goals, today, weekStart])
  const none = week.get('')

  const tier = (id: Exclude<Tier, 'direction'>) => {
    const list = inTier(goals, id)
    return (
      <section className={`rm-tier rm-${id}`}>
        <h2>{L.roadmap.tiers[id]}<small>{L.roadmap.limit(MAX[id])}</small></h2>
        <ul>
          {list.map((g, i) => (
            <GoalRow key={g.id} goal={g} roadmap={roadmap} linked={week.get(g.id)} today={today} opened={id === 'now' && i === 0} onOpenItem={onOpenItem} onDeleted={onDeleted} />
          ))}
          {!VIEW_ONLY && list.length < MAX[id] && (
            <li className="rm-add">
              <Icon name="plus" size={14} />
              <NewGoal onAdd={text => roadmap.add(id, text)} label={`${L.roadmap.tiers[id]} ${L.roadmap.add}`} />
            </li>
          )}
        </ul>
      </section>
    )
  }

  return (
    <>
      <header className="cal-top rm-top">
        <h1 className="cal-title">{L.roadmap.title}</h1>
        <div className="cal-nav">
          <button ref={closeRef} className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
        </div>
      </header>
      <div className="cal-sheet">
        <div className="rm-scroll">
          <div className="rm-page">
            <Field className="rm-direction" value={inTier(goals, 'direction')[0]?.text ?? ''} onSave={roadmap.setDirection} label={L.roadmap.direction} placeholder={L.roadmap.directionPlaceholder} />
            {tier('life')}
            {tier('years')}
            {tier('now')}
            {none && (
              <section className="rm-tier rm-none">
                <h2>{L.roadmap.noGoal}</h2>
                <Week linked={none} onOpenItem={onOpenItem} />
              </section>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

interface RowProps {
  goal: Goal
  roadmap: ReturnType<typeof useRoadmap>
  linked?: Linked
  today: string
  opened: boolean
  onOpenItem: (t: Todo) => void
  onDeleted: (deleted: Deleted | null) => void
}

// 목표 하나 — 이름, 막대, 숫자. 그 아래 줄을 펼치면 이번 주에 이어진 일정과 숫자가 자라 온 그래프
function GoalRow({ goal: g, roadmap, linked, today, opened, onOpenItem, onDeleted }: RowProps) {
  const s = share(g)
  const saveNumber = (text: string, save: (n: number | null) => void) => {
    const n = readNumber(text)
    if (n !== undefined) save(n)
  }
  return (
    <li className="rm-goal">
      <div className="rm-goal-head">
        <Field className="rm-name" value={g.text} onSave={t => t.trim() && roadmap.update(g.id, { text: t.trim() })} label={L.roadmap.name} />
        <div className={`rm-bar${s === null ? ' blank' : ''}`}>{!!s && <span style={{ width: `${Math.min(s, 1) * 100}%` }} />}</div>
        <div className="rm-numbers">
          <Field numeric className="rm-number rm-current" value={show(current(g))} onSave={t => saveNumber(t, n => roadmap.setCurrent(g.id, n))} label={L.roadmap.current} title={VIEW_ONLY ? undefined : L.roadmap.currentHint} />
          <span aria-hidden="true">/</span>
          <Field numeric className="rm-number" value={show(g.target)} onSave={t => saveNumber(t, n => roadmap.update(g.id, { target: n ?? undefined }))} label={L.roadmap.target} title={L.roadmap.target} />
          <Field className="rm-unit" value={g.unit ?? ''} onSave={t => roadmap.update(g.id, { unit: t.trim() || undefined })} label={L.roadmap.unit} placeholder={L.roadmap.unit} />
        </div>
        {!VIEW_ONLY && (
          <button className="rm-del" onClick={() => onDeleted(roadmap.remove(g.id))} title={L.common.delete} aria-label={`${g.text} ${L.common.delete}`}><Icon name="close" size={12} /></button>
        )}
      </div>
      {(g.tier === 'now' || linked || s !== null) && (
        <Week linked={linked} label={g.tier === 'now' ? L.roadmap.noWeek : L.roadmap.graph} opened={opened} onOpenItem={onOpenItem}>
          {s !== null && <GoalChart goal={g} today={today} />}
        </Week>
      )}
    </li>
  )
}

const lengthOf = (t: Todo): string => {
  if (!t.start) return t.kind === 'event' ? L.common.allDay : L.roadmap.todo
  const span = timeSpan({ start: t.start, end: t.end })
  return L.date.duration(span.end - span.start)
}

// 이번 주에 이어진 일정의 개수와 시간 — 누르면 펼친다. 이어진 것이 없으면 label. 목록의 일정을 누르면 달력의 그 일정으로 간다
function Week({ linked, label, opened = false, onOpenItem, children }: { linked?: Linked; label?: string; opened?: boolean; onOpenItem: (t: Todo) => void; children?: ReactNode }) {
  const [open, setOpen] = useState(opened)
  const text = linked ? L.roadmap.week(linked.items.length, linked.minutes ? L.date.duration(linked.minutes) : '') : label
  if (!linked && !children) return <p className="rm-week">{text}</p>
  return (
    <div className="rm-linked">
      <button className="rm-week" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'down' : 'right'} size={14} />{text}</button>
      {open && linked && (
        <ul className="rm-items">
          {linked.items.map(t => (
            <li key={t.id}>
              <button style={{ '--ev': markColor(t) } as CSSProperties} onClick={() => onOpenItem(t)}>
                <span className="cal-agenda-dot" />
                <span className="rm-item-name">{t.text}</span>
                <span>{formatShortDate(t.date!)}</span>
                <span>{lengthOf(t)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && children}
    </div>
  )
}

// 새 목표 칸 — Enter 나 칸을 떠날 때 더한다
function NewGoal({ onAdd, label }: { onAdd: (text: string) => void; label: string }) {
  const [text, setText] = useState('')
  const add = () => {
    if (text.trim()) onAdd(text)
    setText('')
  }
  return (
    <input
      className="rm-name"
      value={text}
      onChange={e => setText(e.target.value)}
      onBlur={add}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return
        if (e.key === 'Enter') add()
        if (e.key === 'Escape') setText('')
      }}
      placeholder={L.roadmap.add}
      aria-label={label}
    />
  )
}
