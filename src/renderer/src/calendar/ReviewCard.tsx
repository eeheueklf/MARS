import { CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { Todo, EVENT_COLORS, shownColor } from '../types/todo'
import { usePalette } from '../hooks/usePalette'
import { useDismiss } from '../hooks/useDismiss'
import { addDays, formatShortDate, weekStartStr } from '../utils/date'
import { minutesByColor, minutesByProject } from './model'
import { doneSummary } from './doneSummary'

type Span = 'day' | 'week'

const sum = (rows: { event: number; task: number }[]) => rows.reduce((n, r) => n + r.event + r.task, 0)

// 하루·주간 돌아보기 — 상단 바의 버튼으로 여는 카드. 고른 날(또는 그 주)에 시간을 잡은 일정과 블록을 색별로 더하고,
// 하루는 지난주 같은 요일과, 한 주는 지난주와 견준다.
// 확정한 코딩 작업은 프로젝트별로도 더하고, 끝낸 일을 마크다운으로 복사할 수 있다.
// 이미 지나간 시간만 센다 — 아직 오지 않은 것은 '앞으로 잡힌 시간'으로 따로 적고, 지난주도 같은 때까지만 센다
export function ReviewCard({ todos, day, today, nowMin }: { todos: Todo[]; day: string; today: string; nowMin: number }) {
  const [open, setOpen] = useState(false)
  const [span, setSpan] = useState<Span>('week')
  const ref = useRef<HTMLDivElement>(null)
  const close = () => setOpen(false)
  useDismiss(ref, open, close)
  const { nameOf, labelOf } = usePalette()

  const from = span === 'week' ? weekStartStr(day) : day
  const to = span === 'week' ? addDays(from, 6) : day
  const { rows, total, before, planned, projects, summary } = useMemo(() => {
    if (!open) return { rows: [], total: 0, before: 0, planned: 0, projects: [], summary: '' }
    const now = { day: today, min: nowMin }
    const rows = minutesByColor(todos, from, to, EVENT_COLORS, now)
    const projects = minutesByProject(todos, from, to, now)
    const total = sum(rows)
    return {
      rows, total, projects,
      summary: doneSummary(todos, from, to, projects),
      before: sum(minutesByColor(todos, addDays(from, -7), addDays(to, -7), EVENT_COLORS, { day: addDays(today, -7), min: nowMin })),
      planned: Math.max(0, sum(minutesByColor(todos, from, to, EVENT_COLORS)) - total),
    }
  }, [open, todos, from, to, today, nowMin])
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
  const dow = L.date.weekdayLong(new Date(day + 'T00:00:00').getDay())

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
          <div className="cal-review-head">
            <span className="cal-review-range">{span === 'week' ? L.date.span(new Date(from + 'T00:00:00'), new Date(to + 'T00:00:00')) : formatShortDate(day)}</span>
            <div className="cal-seg" role="radiogroup" aria-label={L.review.title}>
              {(['day', 'week'] as const).map(s => (
                <button key={s} role="radio" aria-checked={span === s} className={span === s ? 'active' : ''} onClick={() => setSpan(s)}>{L.review[s]}</button>
              ))}
            </div>
          </div>
          {total === 0 && before === 0 && planned === 0 ? <div className="cal-review-note">{L.review.empty}</div> : <>
            <div className="cal-review-total">{L.date.duration(total)}</div>
            {from <= today && (
              <div className="cal-review-note">
                {L.review.compare(span === 'week' ? null : dow, diff === 0 ? null : L.date.duration(Math.abs(diff)), diff > 0, ongoing)}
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
