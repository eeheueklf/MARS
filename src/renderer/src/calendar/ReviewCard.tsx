import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { Todo, EVENT_COLORS, shownColor } from '../types/todo'
import { usePalette } from '../hooks/usePalette'
import { useDismiss } from '../hooks/useDismiss'
import { formatShortDate } from '../utils/date'
import { expandRepeats } from '../../../shared/repeat'
import type { ReviewSpan } from '../../../shared/i18n'
import { minutesByColor, minutesByProject, reviewRange } from './model'
import { doneSummary } from './doneSummary'

const SPANS = ['day', 'week', 'month', 'year'] as const

const sum = (rows: { event: number; task: number }[]) => rows.reduce((n, r) => n + r.event + r.task, 0)

// 돌아보기 — 상단 바의 버튼으로 여는 카드. 고른 날이 든 하루·주·달·해에 시간을 잡은 일정과 블록을 색별로 더하고,
// 하루는 지난주 같은 요일과, 나머지는 바로 앞 주·달·해와 견준다. 보기를 바꾸면 그 보기의 기간(viewSpan)으로 맞춘다.
// 확정한 코딩 작업은 프로젝트별로도 더하고, 끝낸 일을 마크다운으로 복사할 수 있다.
// 이미 지나간 시간만 센다 — 아직 오지 않은 것은 '앞으로 잡힌 시간'으로 따로 적고, 앞 기간도 같은 때까지만 센다.
// records: 반복 일정을 펼치지 않은 것 — 지난해까지 견주려면 달력에 그리는 것보다 넓게 펼쳐야 한다
export function ReviewCard({ records, day, today, nowMin, viewSpan }: { records: Todo[]; day: string; today: string; nowMin: number; viewSpan: ReviewSpan }) {
  const [open, setOpen] = useState(false)
  const [span, setSpan] = useState(viewSpan)
  useEffect(() => setSpan(viewSpan), [viewSpan])
  const ref = useRef<HTMLDivElement>(null)
  const close = () => setOpen(false)
  useDismiss(ref, open, close)
  const { nameOf, labelOf } = usePalette()

  const date = new Date(day + 'T00:00:00')
  const { from, to } = reviewRange(span, day, today)
  const period = {
    day: () => formatShortDate(day),
    week: () => L.date.span(new Date(from + 'T00:00:00'), new Date(to + 'T00:00:00')),
    month: () => L.date.monthTitle(date.getFullYear(), date.getMonth() + 1),
    year: () => L.date.yearTitle(date.getFullYear()),
  }[span]()
  const { rows, total, before, planned, projects, summary } = useMemo(() => {
    if (!open) return { rows: [], total: 0, before: 0, planned: 0, projects: [], summary: '' }
    const { from, to, before } = reviewRange(span, day, today)
    const todos = expandRepeats(records, before.from, to)
    const now = { day: today, min: nowMin }
    const rows = minutesByColor(todos, from, to, EVENT_COLORS, now)
    const projects = minutesByProject(todos, from, to, now)
    const total = sum(rows)
    const fullPeriod = span === 'day' || span === 'week' ? L.review.withYear(Number(from.slice(0, 4)), period) : period
    return {
      rows, total, projects,
      summary: doneSummary(todos, from, to, fullPeriod, projects),
      before: sum(minutesByColor(todos, before.from, before.to, EVENT_COLORS, { day: before.until, min: nowMin })),
      planned: Math.max(0, sum(minutesByColor(todos, from, to, EVENT_COLORS)) - total),
    }
  }, [open, records, span, day, period, today, nowMin])
  // 복사 버튼에 잠깐 띄우는 결과 — 복사할 글이 바뀌면 지운다
  const [copied, setCopied] = useState<'copied' | 'copyFailed' | null>(null)
  useEffect(() => setCopied(null), [summary])
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  const copy = () => navigator.clipboard.writeText(summary).then(() => setCopied('copied'), () => setCopied('copyFailed'))
  const ongoing = from <= today && today <= to
  const diff = total - before

  return (
    <div className="cal-review" ref={ref}>
      <button
        className={`cal-icon-btn${open ? ' active' : ''}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={L.review.title}
        title={L.review.title}
      ><Icon name="chart" /></button>
      {open && (
        <section className="cal-review-card" aria-label={L.review.title}>
          <div className="cal-seg" role="radiogroup" aria-label={L.review.title}>
            {SPANS.map(s => (
              <button key={s} role="radio" aria-checked={span === s} className={span === s ? 'active' : ''} onClick={() => setSpan(s)}>{L.review[s]}</button>
            ))}
          </div>
          <div className="cal-review-range">{period}</div>
          {total === 0 && before === 0 && planned === 0 ? <div className="cal-review-note">{L.review.empty}</div> : <>
            <div className="cal-review-total">{L.date.duration(total)}</div>
            {from <= today && (
              <div className="cal-review-note">
                {L.review.compare(span, L.date.weekdayLong(date.getDay()), diff === 0 ? null : L.date.duration(Math.abs(diff)), diff > 0, ongoing)}
              </div>
            )}
            {planned > 0 && <div className="cal-review-note">{L.review.planned(L.date.duration(planned))}</div>}
            {rows.length > 0 && <>
              <div className="cal-review-share" aria-hidden>
                {rows.map(r => <span key={r.color} style={{ flexGrow: r.event + r.task, background: shownColor(r.color) }} />)}
              </div>
              <ul className="cal-review-colors">
                {rows.map(r => (
                  <li key={r.color} style={{ '--ev': shownColor(r.color) } as CSSProperties}>
                    <span className="cal-agenda-dot" />
                    <span className="cal-review-name">{nameOf(r.color) || labelOf(r.color)}</span>
                    <span>{L.date.duration(r.event + r.task)}</span>
                    <span className="cal-review-percent">{Math.round(((r.event + r.task) / total) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </>}
            {projects.length > 0 && <>
              <h3 className="cal-review-sub">{L.review.projects}</h3>
              <ul className="cal-review-projects">
                {projects.map(p => (
                  <li key={p.project}>
                    <span className="cal-review-name" title={p.project}>{p.project}</span>
                    <span>{L.date.duration(p.minutes)}</span>
                  </li>
                ))}
              </ul>
            </>}
          </>}
          {summary && (
            <button className="cal-btn cal-review-copy" onClick={copy} title={L.review.copyHint}>
              <span role="status">{copied ? L.review[copied] : L.review.copy}</span>
            </button>
          )}
        </section>
      )}
    </div>
  )
}
