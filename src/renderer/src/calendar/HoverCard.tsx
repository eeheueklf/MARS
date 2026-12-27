import { CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Todo, markColor, colorKey } from '../types/todo'
import { groupParts } from '../types/activity'
import { usePalette } from '../hooks/usePalette'
import { formatShortDate } from '../utils/date'
import { DAY_MINUTES, lastDayOf, repeatLabel, timeRange, timeSpan } from './model'

const DELAY_MS = 350
const GAP = 8
const MAX_WORK = 5  // 작업 목록은 여기까지만 적고 나머지는 수로

// data-card 에 적은 id 의 항목을 보여 준다 — 일정·할 일·제안
export type CardOf = (id: string) => { todo: Todo; proposal: boolean; estimated?: boolean; children?: Todo[] } | undefined

function whenText(t: Todo): string {
  const day = formatShortDate(t.date!)
  if (t.start) {
    const { start, end } = timeSpan({ start: t.start, end: t.end })
    return `${day} ${timeRange(start, end)}${end > DAY_MINUTES ? ` (${L.toolbar.nextDay})` : ''} · ${L.date.duration(end - start)}`
  }
  const last = lastDayOf(t)!
  return last === t.date ? `${day} · ${L.common.allDay}` : `${day} – ${formatShortDate(last)}`
}

// 블록 요약 카드 — 블록이나 칩에 마우스를 잠깐 올려 두면 옆에 뜬다. 잘린 제목, 시각, 반복, 작업 목록을 다 적는다.
// 보여 주기만 하므로 마우스를 받지 않고, 누르거나 스크롤하면 바로 사라진다
export function HoverCard({ cardOf }: { cardOf: CardOf }) {
  const [at, setAt] = useState<{ id: string; rect: DOMRect } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const { nameOf } = usePalette()

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let over: Element | null = null
    const hide = () => { clearTimeout(timer); setAt(null) }
    const onOver = (e: PointerEvent) => {
      const el = (e.target as Element).closest?.('[data-card]') ?? null
      if (el === over) return
      over = el
      hide()
      if (!el || e.buttons || e.pointerType === 'touch') return
      timer = setTimeout(() => {
        // 제목을 고치는 중이면 띄우지 않는다
        if (el.isConnected && !el.querySelector('input, textarea')) setAt({ id: el.getAttribute('data-card')!, rect: el.getBoundingClientRect() })
      }, DELAY_MS)
    }
    const onLeave = () => { over = null; hide() }
    document.addEventListener('pointerover', onOver)
    document.documentElement.addEventListener('pointerleave', onLeave)
    window.addEventListener('pointerdown', hide, true)
    window.addEventListener('keydown', hide, true)
    window.addEventListener('scroll', hide, true)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerover', onOver)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('pointerdown', hide, true)
      window.removeEventListener('keydown', hide, true)
      window.removeEventListener('scroll', hide, true)
    }
  }, [])

  const card = at && cardOf(at.id)

  // 오른쪽 → 왼쪽 → 아래 순으로 자리가 있는 곳에
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !at) return
    const { rect } = at
    const w = el.offsetWidth, h = el.offsetHeight
    const right = rect.right + GAP, left = rect.left - GAP - w
    const x = right + w <= innerWidth - GAP ? right : left >= GAP ? left : Math.max(GAP, Math.min(rect.left, innerWidth - GAP - w))
    const beside = x === right || x === left
    const below = rect.bottom + GAP + h <= innerHeight ? rect.bottom + GAP : rect.top - GAP - h
    el.style.left = `${x}px`
    el.style.top = `${Math.max(GAP, beside ? Math.min(rect.top, innerHeight - GAP - h) : below)}px`
  }, [at, card])

  if (!card) return null
  const { todo: t, proposal, estimated, children = [] } = card
  const color = colorKey(t)
  const work = t.work ? groupParts(t.work) : []
  const names = work.flatMap(g => g.works.map(({ name }) => ({ name, project: g.project })))
  const about = [
    proposal ? L.proposal.kicker : color && nameOf(color),
    t.every && repeatLabel(t.every, t.days),
    t.every && t.until && L.repeat.untilDay(formatShortDate(t.until)),
    estimated && L.proposal.estimated,
  ].filter(Boolean).join(' · ')

  return (
    <div ref={ref} className="cal-card" role="tooltip" style={{ '--ev': markColor(t) } as CSSProperties}>
      <div className="cal-card-title"><span className="cal-agenda-dot" />{t.text || L.common.newEvent}</div>
      <div className="cal-card-when">{whenText(t)}</div>
      {about && <div className="cal-card-when">{about}</div>}
      {children.length > 0 && (
        <ul className="cal-card-work">
          {children.map(c => <li key={c.id} className={c.done ? 'done' : undefined}>{c.done ? '✓' : '·'} {c.text}</li>)}
        </ul>
      )}
      {!!t.items?.length && (
        <ul className="cal-card-work">
          {t.items.map((name, i) => <li key={i}>· {name}</li>)}
        </ul>
      )}
      {names.length > 0 && (
        <ul className="cal-card-work">
          {names.slice(0, MAX_WORK).map((n, i) => (
            <li key={i}>{n.name}{n.name !== n.project && <span> {n.project}</span>}</li>
          ))}
          {names.length > MAX_WORK && <li>{L.cal.more(names.length - MAX_WORK)}</li>}
        </ul>
      )}
    </div>
  )
}
