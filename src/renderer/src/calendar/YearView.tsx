import { CSSProperties, useMemo } from 'react'
import { L } from '../i18n'
import { Todo, EVENT_COLORS, markColor, shownColor } from '../types/todo'
import type { Journal } from '../types/journal'
import type { UsageByDay } from '../../../shared/claude'
import { useWeekStart } from '../hooks/useSettings'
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
  onPick: (date: string) => void      // 한 번 누르면 고르기
  onOpenDay: (date: string) => void   // 두 번 누르면 일 보기로
  onSelect: (id: string) => void      // 목록 항목 → 상세 패널
}

// 연 보기 — 왼쪽은 12개월(날짜마다 일정·할 일 수를 색 농도로), 오른쪽은 그해 요약과 고른 날
export function YearView({ anchor, todos, today, journals, usage, selectedId, onPick, onOpenDay, onSelect }: Props) {
  const year = Number(anchor.slice(0, 4))
  const weekStart = useWeekStart()
  const counts = useMemo(() => countByDate(todos), [todos])
  const summary = useMemo(() => yearSummary(counts, year), [counts, year])
  const max = summary.busiestDay ? counts.get(summary.busiestDay)! : 0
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
                  const n = counts.get(d) ?? 0
                  const cls = `cal-year-day heat-${heatLevel(n, max)}${d === today ? ' today' : ''}${d === anchor ? ' selected' : ''}`
                  return (
                    <button
                      key={d}
                      className={cls}
                      onClick={() => onPick(d)}
                      onDoubleClick={() => onOpenDay(d)}
                      title={`${formatShortDate(d)} · ${L.cal.itemCount(n)}\n${L.cal.yearPickHint}`}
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
        selectedId={selectedId} onOpenDay={onOpenDay} onSelect={onSelect}
      />
    </div>
  )
}

function YearSide({ year, day, todos, journals, usage, summary, selectedId, onOpenDay, onSelect }: {
  year: number
  day: string
  todos: Todo[]
  journals: Journal[]
  usage: UsageByDay
  summary: ReturnType<typeof yearSummary>
  selectedId: string | null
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
  const colorTimes = useMemo(() => minutesByColor(todos, year, EVENT_COLORS), [todos, year])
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
      <div className="cal-year-side-head">{L.date.yearTitle(year)}</div>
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
          <dl className="cal-year-colors">
            {colorTimes.map(([c, mins]) => (
              <div key={c} className="cal-year-color" style={{ '--ev': shownColor(c) } as CSSProperties}>
                <dt aria-label={labelOf(c)}>{nameOf(c)}</dt>
                <dd>{L.date.duration(mins)}</dd>
              </div>
            ))}
          </dl>
        </>
      )}

      <div className="cal-year-side-head">{formatShortDate(day)}</div>
      <div className="cal-year-day-list">
        {items.length === 0 && <div className="cal-agenda-empty">{L.cal.noEvents}</div>}
        {items.map(({ todo, time }) => (
          <button
            key={todo.id}
            className={`cal-agenda-item${todo.id === selectedId ? ' selected' : ''}`}
            style={{ '--ev': markColor(todo) } as CSSProperties}
            onClick={() => onSelect(todo.id)}
          >
            <span className="cal-agenda-bar" />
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
