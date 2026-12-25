import { CSSProperties, useMemo } from 'react'
import { L } from '../i18n'
import { Todo, EVENT_COLORS, markColor, offFocus, shownColor } from '../types/todo'
import type { Journal } from '../types/journal'
import type { UsageByDay } from '../../../shared/claude'
import { useHolidayName, useWeekStart } from '../hooks/useSettings'
import { usePalette } from '../hooks/usePalette'
import { formatShortDate } from '../utils/date'
import { formatTokens } from './TokenTag'
import { weekdayHeads, monthCells, countByDate, heatLevel, yearSummary, minutesByColor, dayItems } from './model'

interface Props {
  anchor: string       // 고른 날 — 해는 여기서
  todos: Todo[]
  today: string
  journals: Journal[]
  usage: UsageByDay
  selectedId: string | null
  focusColor: string | null                     // 걸러 보는 색 — 달력의 망점을 이 색의 것만으로 찍는다
  onFocusColor: (color: string | null) => void
  onPick: (date: string) => void      // 한 번 누르면 고르기
  onOpenDay: (date: string) => void   // 두 번 누르면 일 보기로
  onSelect: (id: string) => void      // 목록 항목 → 상세 패널
}

// 인쇄물의 십자 맞춤표 — 연 보기 요약 머리의 장식
const REGISTRATION_MARK = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden>
    <circle cx="8" cy="8" r="5" />
    <path d="M8 0v16M0 8h16" />
  </svg>
)

// 연 보기 — 왼쪽은 12개월(날짜마다 일정·할 일 수를 망점 크기로), 오른쪽은 그해 요약과 고른 날
export function YearView({ anchor, todos, today, journals, usage, selectedId, focusColor, onFocusColor, onPick, onOpenDay, onSelect }: Props) {
  const year = Number(anchor.slice(0, 4))
  const weekStart = useWeekStart()
  const holidayName = useHolidayName()
  const counts = useMemo(() => countByDate(todos), [todos])
  const summary = useMemo(() => yearSummary(counts, year), [counts, year])
  // 달력에 찍을 수 — 걸러 보는 중이면 그 색의 것만 (요약은 늘 한 해 전체)
  const shown = useMemo(() => (focusColor ? countByDate(todos, focusColor) : counts), [todos, focusColor, counts])
  const busiest = focusColor ? yearSummary(shown, year).busiestDay : summary.busiestDay
  const max = busiest ? shown.get(busiest)! : 0
  const heads = weekdayHeads(weekStart)

  return (
    <div className="cal-yearsplit">
      <div className="cal-year">
        {Array.from({ length: 12 }, (_, i) => {
          const month = `${year}-${String(i + 1).padStart(2, '0')}`
          const cells = monthCells(month + '-01')
          return (
            <section key={month} className="cal-year-month">
              <h2 className="cal-year-title">{L.date.monthShort(i + 1)}</h2>
              <div className="cal-year-grid">
                {heads.map(w => <span key={w.dow} className="cal-year-dow">{w.label}</span>)}
                {cells.map(d => {
                  if (d.slice(0, 7) !== month) return <span key={d} />  // 다른 달 날짜는 비운다
                  const n = shown.get(d) ?? 0
                  const holiday = holidayName(d)
                  const cls = `cal-year-day heat-${heatLevel(n, max)}${holiday ? ' holiday' : ''}${d === today ? ' today' : ''}${d === anchor ? ' selected' : ''}`
                  return (
                    <button
                      key={d}
                      className={cls}
                      onClick={() => onPick(d)}
                      onDoubleClick={() => onOpenDay(d)}
                      title={`${formatShortDate(d)}${holiday ? ` ${holiday}` : ''} · ${L.cal.itemCount(n)}\n${L.cal.yearPickHint}`}
                    >
                      {Number(d.slice(8))}
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
      <YearSide
        year={year} day={anchor} todos={todos} journals={journals} usage={usage} summary={summary}
        selectedId={selectedId} focusColor={focusColor} onFocusColor={onFocusColor} onOpenDay={onOpenDay} onSelect={onSelect}
      />
    </div>
  )
}

function YearSide({ year, day, todos, journals, usage, summary, selectedId, focusColor, onFocusColor, onOpenDay, onSelect }: {
  year: number
  day: string
  todos: Todo[]
  journals: Journal[]
  usage: UsageByDay
  summary: ReturnType<typeof yearSummary>
  selectedId: string | null
  focusColor: string | null
  onFocusColor: (color: string | null) => void
  onOpenDay: (date: string) => void
  onSelect: (id: string) => void
}) {
  const prefix = `${year}-`
  const journalDays = useMemo(
    () => new Set(journals.filter(j => j.date.startsWith(prefix) && j.content.trim()).map(j => j.date)).size,
    [journals, prefix]
  )
  const tokens = useMemo(
    () => Object.entries(usage).reduce((sum, [d, u]) => (d.startsWith(prefix) ? sum + u.output : sum), 0),
    [usage, prefix]
  )
  const items = useMemo(() => dayItems(todos, day), [todos, day])
  const colorTimes = useMemo(() => minutesByColor(todos, `${year}-01-01`, `${year}-12-31`, EVENT_COLORS), [todos, year])
  const { nameOf, labelOf } = usePalette()
  const journal = journals.find(j => j.date === day && j.content.trim())

  const stats: [string, string][] = [
    [L.cal.yearItems, String(summary.total)],
    [L.cal.yearBusiestMonth, summary.busiestMonth ? L.date.monthShort(Number(summary.busiestMonth.slice(5))) : '—'],
    [L.cal.yearBusiestDay, summary.busiestDay ? formatShortDate(summary.busiestDay) : '—'],
    [L.cal.yearJournalDays, L.cal.daysCount(journalDays)],
  ]
  if (tokens > 0) stats.push([L.cal.yearTokens, formatTokens(tokens)])

  return (
    <aside className="cal-year-side">
      <div className="cal-year-side-head cal-year-side-title">{L.date.yearTitle(year)}{REGISTRATION_MARK}</div>
      <dl className="cal-year-stats">
        {stats.map(([k, v]) => (
          <div key={k} className="cal-year-stat">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      {colorTimes.length > 0 && (
        <>
          <div className="cal-year-side-head">{L.cal.yearColorTimes}</div>
          {/* 색별 비율 — 정확한 시간은 아래 목록에 있으니 화면 낭독기는 건너뛴다 */}
          <div className="cal-year-share" aria-hidden>
            {colorTimes.map(({ color: c, event, task }) => (
              <span key={c} className={focusColor && focusColor !== c ? 'dim' : undefined} style={{ flexGrow: event + task, background: shownColor(c) }} />
            ))}
          </div>
          {/* 줄을 누르면 그 색으로 걸러 본다 (다시 누르면 모두). 일정과 할 일이 다 있으면 아래에 나눠 적는다 */}
          <ul className="cal-year-colors">
            {colorTimes.map(({ color: c, event, task }) => (
              <li key={c}>
                <button
                  className={`cal-year-color${focusColor === c ? ' active' : ''}`}
                  style={{ '--ev': shownColor(c) } as CSSProperties}
                  aria-pressed={focusColor === c}
                  aria-label={`${labelOf(c)} ${L.date.duration(event + task)}`}
                  title={labelOf(c)}
                  onClick={() => onFocusColor(focusColor === c ? null : c)}
                >
                  <span className="cal-year-color-name">{nameOf(c)}</span>
                  <span className="cal-year-color-time">{L.date.duration(event + task)}</span>
                  {event > 0 && task > 0 && (
                    <span className="cal-year-color-split">{L.cal.yearColorSplit(L.date.duration(event), L.date.duration(task))}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="cal-year-side-head">{formatShortDate(day)}</div>
      <div className="cal-year-day-list">
        {items.length === 0 && <div className="cal-agenda-empty">{L.cal.noEvents}</div>}
        {items.map(({ todo, time }) => (
          <button
            key={todo.id}
            className={`cal-agenda-item${todo.id === selectedId ? ' selected' : offFocus(todo, focusColor) ? ' dim' : ''}`}
            style={{ '--ev': markColor(todo) } as CSSProperties}
            onClick={() => onSelect(todo.id)}
          >
            <span className="cal-agenda-dot" />
            <span className="cal-agenda-text">{todo.text}</span>
            <span className="cal-agenda-time">{time ?? L.common.allDay}</span>
          </button>
        ))}
      </div>
      {journal && (
        <button className="cal-year-journal" onClick={() => onOpenDay(day)} title={L.cal.openJournal}>
          {journal.content.trim()}
        </button>
      )}
    </aside>
  )
}
