import { CSSProperties, KeyboardEvent, useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { Goal, Tier } from '../types/goal'
import type { useRoadmap } from '../hooks/useRoadmap'
import type { Deleted } from '../hooks/useUndo'
import { VIEW_ONLY } from '../hooks/useRecords'
import { GoalChart, goalColor } from './GoalChart'
import { MAX, current, inTier, readNumber, share } from './roadmap'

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
  today: string
  onDeleted: (deleted: Deleted | null) => void
  onClose: () => void
}

// 본문 자리에 여는 로드맵 — 설정·노트처럼 달력을 잠시 대신한다.
// 12칸 격자에 놓는다: 방향 8 + 평생 4, 3년 4 + 4 + 4, 그래프 8 + 지금 4. 묶음은 선 대신 여백으로 나눈다 (Roadmap.css).
// 목표를 누르면 그래프가 그 목표의 것이 된다
export function RoadmapPage({ roadmap, today, onDeleted, onClose }: Props) {
  const { goals } = roadmap
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = goals.find(g => g.id === pickedId)
  const closeRef = useRef<HTMLButtonElement>(null)
  // 키보드로 열어도 바로 로드맵에서 이어 가게
  useEffect(() => closeRef.current?.focus(), [])

  const saveNumber = (text: string, save: (n: number | null) => void) => {
    const n = readNumber(text)
    if (n !== undefined) save(n)
  }

  const tile = (g: Goal) => {
    const s = share(g)
    return (
      <li
        key={g.id}
        className={`rm-goal${g.id === picked?.id ? ' picked' : ''}`}
        style={{ '--goal': goalColor(g) } as CSSProperties}
        onClick={() => setPickedId(g.id)}
        onFocus={() => setPickedId(g.id)}
      >
        <div className="rm-goal-head">
          <Field className="rm-name" value={g.text} onSave={t => t.trim() && roadmap.update(g.id, { text: t.trim() })} label={L.roadmap.name} />
          {!VIEW_ONLY && (
            <button
              className="rm-del"
              onClick={e => { e.stopPropagation(); onDeleted(roadmap.remove(g.id)) }}
              title={L.common.delete}
              aria-label={`${g.text} ${L.common.delete}`}
            ><Icon name="close" size={12} /></button>
          )}
        </div>
        <div className="rm-numbers">
          <Field numeric className="rm-number rm-current" value={show(current(g))} onSave={t => saveNumber(t, n => roadmap.setCurrent(g.id, n))} label={L.roadmap.current} title={VIEW_ONLY ? undefined : L.roadmap.currentHint} />
          <span aria-hidden="true">/</span>
          <Field numeric className="rm-number" value={show(g.target)} onSave={t => saveNumber(t, n => roadmap.update(g.id, { target: n ?? undefined }))} label={L.roadmap.target} title={L.roadmap.target} />
          <Field className="rm-unit" value={g.unit ?? ''} onSave={t => roadmap.update(g.id, { unit: t.trim() || undefined })} label={L.roadmap.unit} placeholder={L.roadmap.unit} />
        </div>
        <div className={`rm-bar${s === null ? ' blank' : ''}`}>{!!s && <span style={{ width: `${Math.min(s, 1) * 100}%` }} />}</div>
      </li>
    )
  }

  const tier = (id: Exclude<Tier, 'direction'>) => {
    const list = inTier(goals, id)
    return (
      <section className={`rm-tier rm-${id}`}>
        <h2>{L.roadmap.tiers[id]}<small>{L.roadmap.limit(MAX[id])}</small></h2>
        <ul>
          {list.map(tile)}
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
            <div className="rm-direction">
              <Field className="rm-direction-text" value={inTier(goals, 'direction')[0]?.text ?? ''} onSave={roadmap.setDirection} label={L.roadmap.direction} placeholder={L.roadmap.directionPlaceholder} />
            </div>
            {tier('life')}
            {tier('years')}
            <GoalChart goals={goals} picked={picked} today={today} onShowAll={() => setPickedId(null)} />
            {tier('now')}
          </div>
        </div>
      </div>
    </>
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
