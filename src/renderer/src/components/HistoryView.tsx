import React, { useState, useMemo } from 'react'
import { Note } from '../types/note'
import { Todo } from '../types/todo'
import { Journal } from '../types/journal'
import { PlannerData, ACTIVITIES, ActivityType } from '../types/planner'
import { useActivityLabels } from '../hooks/useActivityLabels'
import {
  todayStr, formatDate, formatShortDate, formatMonthLabel, getCalendarCells
} from '../utils/date'

interface Props {
  notes: Note[]
  allTodos: Todo[]
  journals: Journal[]
  plannerData: PlannerData
}

function fmtMins(mins: number) {
  if (mins === 0) return '0m'
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  return `${m}m`
}

function getDayActivityStats(
  plannerData: PlannerData,
  date: string,
  labels: Record<ActivityType, string>,
) {
  const day = plannerData[date]
  if (!day) return []
  return ACTIVITIES.map(a => {
    const mins = Object.values(day.actual).filter(v => v === a.id).length * 10
    return { ...a, label: labels[a.id], mins }
  }).filter(s => s.mins > 0)
}

export function HistoryView({ notes, allTodos, journals, plannerData }: Props) {
  const { labels } = useActivityLabels()
  const today = todayStr()
  const todayDate = new Date(today + 'T00:00:00')
  const [year, setYear] = useState(todayDate.getFullYear())
  const [month, setMonth] = useState(todayDate.getMonth())
  const [selectedDate, setSelectedDate] = useState<string | null>(today)
  const [search, setSearch] = useState('')

  const recordDates = useMemo(() => {
    const set = new Set<string>()
    notes.forEach(n => { if (!n.archived) set.add(n.createdAt.slice(0, 10)) })
    allTodos.forEach(t => {
      if (t.date) set.add(t.date)
      t.completedDates?.forEach(d => set.add(d))
    })
    journals.forEach(j => set.add(j.date))
    Object.entries(plannerData).forEach(([date, day]) => {
      if (day && Object.keys(day.actual).length > 0) set.add(date)
    })
    return set
  }, [notes, allTodos, journals, plannerData])

  const dotColorByDate = useMemo(() => {
    const map: Record<string, string> = {}
    Object.entries(plannerData).forEach(([date, day]) => {
      if (!day) return
      const counts: Partial<Record<ActivityType, number>> = {}
      Object.values(day.actual).forEach(a => {
        counts[a] = (counts[a] ?? 0) + 1
      })
      let topId: ActivityType | null = null
      let topCount = 0
      for (const a of ACTIVITIES) {
        const c = counts[a.id] ?? 0
        if (c > topCount) { topCount = c; topId = a.id }
      }
      if (topId) {
        map[date] = ACTIVITIES.find(a => a.id === topId)!.color
      }
    })
    return map
  }, [plannerData])

  const cells = getCalendarCells(year, month)

  const prevMonth = () => {
    if (month === 0) { setYear(y => y - 1); setMonth(11) }
    else setMonth(m => m - 1)
    setSelectedDate(null)
  }

  const nextMonth = () => {
    if (month === 11) { setYear(y => y + 1); setMonth(0) }
    else setMonth(m => m + 1)
    setSelectedDate(null)
  }

  const dayNotes = selectedDate
    ? notes.filter(n => !n.archived && n.createdAt.slice(0, 10) === selectedDate)
    : []
  const dayEvents: Todo[] = selectedDate
    ? allTodos.filter(t => t.kind === 'event' && t.date === selectedDate)
    : []
  const dayTodos: Todo[] = selectedDate ? [
    ...allTodos.filter(t => t.kind !== 'event' && !t.repeat && t.date === selectedDate),
    ...allTodos
      .filter(t => t.repeat === 'daily' && t.completedDates?.includes(selectedDate))
      .map(t => ({ ...t, done: true })),
  ] : []
  const dayJournal = selectedDate ? journals.find(j => j.date === selectedDate) : null
  const dayActivityStats = selectedDate ? getDayActivityStats(plannerData, selectedDate, labels) : []

  return (
    <div className="history-view">
      <div className="history-search-row">
        <input
          className="history-search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="메모, 할 일, 일기 검색"
        />
        {search && <button className="history-search-clear" onClick={() => setSearch('')}>×</button>}
      </div>

      {search.trim() ? (
        <div className="history-results">
          {(() => {
            const q = search.trim().toLowerCase()
            const matchedNotes = notes.filter(n => !n.archived &&
              (n.content.toLowerCase().includes(q) || n.title.toLowerCase().includes(q)))
            const matchedTodos = allTodos.filter(t => t.text.toLowerCase().includes(q))
            const matchedJournals = journals.filter(j => j.content.toLowerCase().includes(q))
            return <>
              {matchedNotes.length === 0 && matchedTodos.length === 0 && matchedJournals.length === 0 && (
                <div className="history-empty">검색 결과 없음</div>
              )}
              {matchedNotes.map(n => (
                <div key={n.id} className="history-result-item">
                  <span className="history-result-type">메모</span>
                  <span className="history-result-date">{formatDate(n.createdAt)}</span>
                  <div className="history-result-text">{n.content || n.title}</div>
                </div>
              ))}
              {matchedTodos.map(t => (
                <div key={t.id} className="history-result-item">
                  <span className="history-result-type">{t.kind === 'event' ? '일정' : '할 일'}</span>
                  <span className="history-result-date">{t.date ? formatShortDate(t.date) : ''}</span>
                  <div className={`history-result-text${t.done ? ' done' : ''}`}>{t.text}</div>
                </div>
              ))}
              {matchedJournals.map(j => (
                <div key={j.id} className="history-result-item">
                  <span className="history-result-type">일기</span>
                  <span className="history-result-date">{formatShortDate(j.date)}</span>
                  <div className="history-result-text">{j.content.slice(0, 80)}</div>
                </div>
              ))}
            </>
          })()}
        </div>
      ) : (
        <>
          <div className="history-cal">
            <div className="history-cal-header">
              <button className="history-cal-nav" onClick={prevMonth}>‹</button>
              <span className="history-cal-month">{formatMonthLabel(year, month)}</span>
              <button className="history-cal-nav" onClick={nextMonth}>›</button>
            </div>
            <div className="history-cal-weekdays">
              {['일', '월', '화', '수', '목', '금', '토'].map(d => (
                <div key={d} className="history-cal-weekday">{d}</div>
              ))}
            </div>
            {selectedDate ? (
              <div className="history-cal-grid">
                {(() => {
                  const idx = cells.indexOf(selectedDate)
                  const rowStart = idx >= 0 ? Math.floor(idx / 7) * 7 : 0
                  return cells.slice(rowStart, rowStart + 7).map((dateStr, i) => {
                    if (!dateStr) return <div key={i} className="history-cal-cell empty" />
                    const isFuture = dateStr > today
                    const isToday = dateStr === today
                    const hasRecord = recordDates.has(dateStr)
                    const dayNum = parseInt(dateStr.slice(8), 10)
                    return (
                      <div
                        key={dateStr}
                        className={[
                          'history-cal-cell',
                          isToday ? 'today' : '',
                          hasRecord ? 'has-record' : '',
                          isFuture ? 'future' : '',
                          selectedDate === dateStr ? 'selected' : '',
                        ].filter(Boolean).join(' ')}
                        onClick={() => setSelectedDate(d => d === dateStr ? null : dateStr)}
                      >
                        <span>{dayNum}</span>
                        {hasRecord && (
                          <div
                            className="history-cal-dot"
                            style={dotColorByDate[dateStr] ? { background: dotColorByDate[dateStr] } : undefined}
                          />
                        )}
                      </div>
                    )
                  })
                })()}
              </div>
            ) : (
              <div className="history-cal-grid">
                {cells.map((dateStr, i) => {
                  if (!dateStr) return <div key={i} className="history-cal-cell empty" />
                  const isFuture = dateStr > today
                  const isToday = dateStr === today
                  const hasRecord = recordDates.has(dateStr)
                  const dayNum = parseInt(dateStr.slice(8), 10)
                  return (
                    <div
                      key={dateStr}
                      className={[
                        'history-cal-cell',
                        isToday ? 'today' : '',
                        hasRecord ? 'has-record' : '',
                        isFuture ? 'future' : '',
                      ].filter(Boolean).join(' ')}
                      onClick={() => setSelectedDate(dateStr)}
                    >
                      <span>{dayNum}</span>
                      {hasRecord && (
                          <div
                            className="history-cal-dot"
                            style={dotColorByDate[dateStr] ? { background: dotColorByDate[dateStr] } : undefined}
                          />
                        )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {selectedDate && (
            <div className="history-detail">
              <div className="history-detail-date-label">{formatShortDate(selectedDate)}</div>

              {dayActivityStats.length > 0 && (
                <div className="history-detail-section">
                  <div className="history-detail-section-title">활동 시간</div>
                  <div className="history-activity-list">
                    {dayActivityStats.map(s => (
                      <div key={s.id} className="history-activity-item">
                        <span className="history-activity-dot" style={{ background: s.color }} />
                        <span className="history-activity-name">{s.label}</span>
                        <span className="history-activity-time">{fmtMins(s.mins)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {dayNotes.length > 0 && (
                <div className="history-detail-section">
                  <div className="history-detail-section-title">메모</div>
                  {dayNotes.map(n => (
                    <div key={n.id} className="history-detail-memo">
                      <span className="history-detail-time">{formatDate(n.createdAt)}</span>
                      <div>{n.content || n.title}</div>
                    </div>
                  ))}
                </div>
              )}

              {dayEvents.length > 0 && (
                <div className="history-detail-section">
                  <div className="history-detail-section-title">일정</div>
                  <ul className="history-detail-todos">
                    {dayEvents.map(ev => (
                      <li key={ev.id}>
                        <span className="todo-event-marker" />
                        <span>{ev.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {dayTodos.length > 0 && (
                <div className="history-detail-section">
                  <div className="history-detail-section-title">할 일</div>
                  <ul className="history-detail-todos">
                    {dayTodos.filter(t => !t.parentId).map(t => {
                      const kids = dayTodos.filter(c => c.parentId === t.id)
                      return (
                        <React.Fragment key={t.id}>
                          {kids.length > 0 ? (
                            <li className="history-todo-group-header">
                              <span>{t.text}</span>
                            </li>
                          ) : (
                            <li className={t.done ? 'done' : ''}>
                              <span>{t.done ? '✓' : '○'}</span>
                              <span>{t.text}</span>
                            </li>
                          )}
                          {kids.map(c => (
                            <li key={c.id} className={`history-child-todo${c.done ? ' done' : ''}`}>
                              <span>{c.done ? '✓' : '○'}</span>
                              <span>{c.text}</span>
                            </li>
                          ))}
                        </React.Fragment>
                      )
                    })}
                  </ul>
                </div>
              )}

              {dayJournal && (
                <div className="history-detail-section">
                  <div className="history-detail-section-title">일기</div>
                  <div className="history-detail-journal">{dayJournal.content}</div>
                </div>
              )}

              {dayNotes.length === 0 && dayEvents.length === 0 && dayTodos.length === 0 && !dayJournal && dayActivityStats.length === 0 && (
                <div className="history-empty">이 날의 기록이 없어요</div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
