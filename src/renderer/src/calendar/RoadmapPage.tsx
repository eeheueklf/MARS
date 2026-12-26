import { CSSProperties, Fragment, KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { Goal } from '../types/goal'
import type { Roadmap } from '../hooks/useRoadmap'
import { VIEW_ONLY } from '../hooks/useRecords'
import { useWeekStart } from '../hooks/useSettings'
import { type Todo, markColor } from '../types/todo'
import { expandRepeats } from '../../../shared/repeat'
import { addDays, formatShortDate, weekStartStr } from '../utils/date'
import { GoalChart, withUnit } from './GoalChart'
import { type BoardHandle, RoadmapBoard } from './RoadmapBoard'
import { timeSpan } from './model'
import { type Linked, current, inRows, inTier, linkedItems, readNumber, share, stepsOf } from './roadmap'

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
      title={title ?? (numeric ? undefined : shown || undefined)}
      placeholder={VIEW_ONLY ? undefined : placeholder}
      inputMode={numeric ? 'decimal' : undefined}
    />
  )
}

const show = (n: number | undefined) => n === undefined ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 6 })

interface Props {
  roadmap: Roadmap
  records: Todo[]
  today: string
  onOpenItem: (t: Todo) => void  // 달력에서 그 일정으로
  undoName?: string              // 되돌릴 것의 이름 — 없으면 되돌릴 것이 없다
  onUndo: () => void
  onClose: () => void
}

const weekTime = (linked: Linked) => linked.minutes ? L.date.duration(linked.minutes) : ''

// 본문 자리에 여는 로드맵 — 설정·노트처럼 달력을 잠시 대신한다.
// 맨 위는 진척도: 지금 목표마다 숫자가 닿은 단계(결과)와 이번 주에 쓴 시간(행동)이 한 줄에 있고, 3년과 평생 목표로 이어진다.
// 그 아래는 고른 목표의 이번 주 일정과 그래프, 옆은 사진과 글을 놓는 판
export function RoadmapPage({ roadmap, records, today, onOpenItem, undoName, onUndo, onClose }: Props) {
  const { goals } = roadmap
  const closeRef = useRef<HTMLButtonElement>(null)
  const boardRef = useRef<BoardHandle>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // 키보드로 열어도 바로 로드맵에서 이어 가게
  useEffect(() => closeRef.current?.focus(), [])
  const weekStart = useWeekStart()
  const week = useMemo(() => {
    const from = weekStartStr(today)
    const to = addDays(from, 6)
    return linkedItems(expandRepeats(records, from, to), goals, from, to)
  }, [records, goals, today, weekStart])

  const now = inRows(goals, 'now')
  const years = inRows(goals, 'years')
  const life = inTier(goals, 'life')[0]
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = goals.find(g => g.id === pickedId && g.tier !== 'direction') ?? now.find(g => !!g)
  const linked = picked && week.get(picked.id)
  const none = week.get('')

  // 사진을 놓지 못한 까닭 — 잠깐 보였다 사라진다
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(id)
  }, [notice])
  const [dropping, setDropping] = useState(false)
  useEffect(() => {
    if (VIEW_ONLY) return
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea') || !e.clipboardData?.files.length) return
      e.preventDefault()
      boardRef.current?.addPhotos(e.clipboardData.files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [])

  const pickProps = (g: Goal) => ({ onClick: () => setPickedId(g.id), onFocus: () => setPickedId(g.id) })
  const add = (tier: 'now' | 'years' | 'life', row?: number) => !VIEW_ONLY && (
    <div className="rm-add"><Icon name="plus" size={14} /><NewGoal onAdd={text => roadmap.add(tier, text, row)} label={`${L.roadmap.tiers[tier]} ${L.roadmap.add}`} /></div>
  )
  const far = (g: Goal | undefined, className: string, style: CSSProperties | undefined, empty: ReactNode) => (
    <div className={`rm-far ${className}${g ? '' : ' empty'}${g && g === picked ? ' picked' : ''}`} style={style} {...(g ? pickProps(g) : {})}>
      {g ? <GoalFields goal={g} roadmap={roadmap} /> : empty}
    </div>
  )

  return (
    <>
      <header className="cal-top rm-top">
        <h1 className="cal-title">{L.roadmap.title}</h1>
        <div className="cal-nav">
          <button ref={closeRef} className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
        </div>
      </header>
      <div className="cal-sheet">
        <div
          className={`rm-scroll${dropping ? ' dropping' : ''}`}
          onDragOver={e => { if (!VIEW_ONLY && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true) } }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false) }}
          onDrop={e => {
            setDropping(false)
            if (VIEW_ONLY || !e.dataTransfer.files.length) return
            e.preventDefault()
            boardRef.current?.addPhotos(e.dataTransfer.files, e)
          }}
        >
          <div className="rm-page">
            <Field className="rm-direction" value={inTier(goals, 'direction')[0]?.text ?? ''} onSave={roadmap.setDirection} label={L.roadmap.direction} placeholder={L.roadmap.directionPlaceholder} />

            <div className="rm-tree">
              <h2 className="rm-head-now">{L.roadmap.tiers.now}</h2>
              <h2 className="rm-head-years">{L.roadmap.tiers.years}</h2>
              <h2 className="rm-head-life">{L.roadmap.tiers.life}</h2>
              {now.map((g, i) => {
                const row = { '--row': i } as CSSProperties
                const own = g && week.get(g.id)
                return [
                  <div key={`now${i}`} className={`rm-now${g && g === picked ? ' picked' : ''}`} style={row} {...(g ? pickProps(g) : {})}>
                    {g ? <>
                      <div className="rm-goal">
                        <GoalFields goal={g} roadmap={roadmap} />
                        <p className="rm-did">{own ? weekTime(own) ? L.roadmap.did(weekTime(own)) : L.roadmap.week(own.items.length, '') : L.roadmap.noWeek}</p>
                      </div>
                      <Steps goal={g} />
                    </> : add('now', i)}
                  </div>,
                  <Fragment key={`years${i}`}>{far(years[i], `rm-years${g ? ' from' : ''}${life ? ' to' : ''}`, row, add('years', i))}</Fragment>,
                ]
              })}
              {far(life, 'rm-life', undefined, add('life'))}
            </div>

            <div className="rm-low">
              <RoadmapBoard ref={boardRef} roadmap={roadmap} onNotice={setNotice} />
              <aside className="rm-side">
                {picked && (
                  <section>
                    <h2>{picked.text}</h2>
                    <p className="rm-week">{linked ? L.roadmap.week(linked.items.length, weekTime(linked)) : L.roadmap.noWeek}</p>
                    {linked && <Items linked={linked} onOpenItem={onOpenItem} />}
                    {share(picked) !== null && <GoalChart goal={picked} today={today} />}
                  </section>
                )}
                {none && <NoGoal linked={none} onOpenItem={onOpenItem} />}
              </aside>
            </div>
          </div>
        </div>
      </div>
      {notice && <p className="rm-notice" role="status">{notice}</p>}
      {!VIEW_ONLY && (
        <div className="cal-bar rm-bar">
          <button className="cal-bar-btn cal-bar-text" onClick={() => fileRef.current!.click()}>{L.board.addPhoto}</button>
          <button className="cal-bar-btn cal-bar-text" onClick={() => boardRef.current?.write()}>{L.board.addText}</button>
          <button className="cal-bar-btn cal-bar-text" disabled={undoName === undefined} onClick={onUndo} title={undoName ? `${undoName} (Ctrl+Z)` : 'Ctrl+Z'}>{L.undo.undo}</button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => {
            const files = [...e.currentTarget.files!]
            e.currentTarget.value = ''  // 같은 사진을 다시 골라도 놓이게
            if (files.length) boardRef.current?.addPhotos(files)
          }} />
        </div>
      )}
    </>
  )
}

// 목표의 이름과 숫자 — 그 자리에서 고친다
function GoalFields({ goal: g, roadmap }: { goal: Goal; roadmap: Roadmap }) {
  const saveNumber = (text: string, save: (n: number | null) => void) => {
    const n = readNumber(text)
    if (n !== undefined) save(n)
  }
  return (
    <div className="rm-fields">
      <Field className="rm-name" value={g.text} onSave={t => t.trim() && roadmap.update(g.id, { text: t.trim() })} label={L.roadmap.name} title={g.text} />
      <div className="rm-numbers">
        <Field numeric className="rm-number rm-current" value={show(current(g))} onSave={t => saveNumber(t, n => roadmap.setCurrent(g.id, n))} label={L.roadmap.current} title={VIEW_ONLY ? undefined : L.roadmap.currentHint} />
        <span aria-hidden="true">/</span>
        <Field numeric className="rm-number" value={show(g.target)} onSave={t => saveNumber(t, n => roadmap.update(g.id, { target: n ?? undefined }))} label={L.roadmap.target} title={L.roadmap.target} />
        <Field className="rm-unit" value={g.unit ?? ''} onSave={t => roadmap.update(g.id, { unit: t.trim() || undefined })} label={L.roadmap.unit} placeholder={L.roadmap.unit} />
      </div>
      {!VIEW_ONLY && (
        <button className="rm-del" onClick={e => { e.stopPropagation(); roadmap.remove(g) }} title={L.common.delete} aria-label={`${g.text} ${L.common.delete}`}><Icon name="close" size={12} /></button>
      )}
    </div>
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

// 어느 목표에도 닿지 않은 이번 주 일정 — 접어 두었다가 누르면 펼친다
function NoGoal({ linked, onOpenItem }: { linked: Linked; onOpenItem: (t: Todo) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <section>
      <h2>{L.roadmap.noGoal}</h2>
      <button className="rm-week" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'down' : 'right'} size={14} />{L.roadmap.week(linked.items.length, weekTime(linked))}</button>
      {open && <Items linked={linked} onOpenItem={onOpenItem} />}
    </section>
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
