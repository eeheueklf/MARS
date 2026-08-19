import { useState, useRef } from 'react'
import { ActivityType, ACTIVITIES, DEFAULT_PLAN } from '../types/planner'
import { usePlanner } from '../hooks/usePlanner'
import { useActivityLabels } from '../hooks/useActivityLabels'
import { todayStr, formatShortDate } from '../utils/date'

const HOURS = Array.from({ length: 16 }, (_, i) => i + 7) // 7~22
const MINUTES = [0, 10, 20, 30, 40, 50]

function timeKey(h: number, m: number) {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function fmtMins(mins: number) {
  if (mins === 0) return '0m'
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`
  return `${m}m`
}

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function PlannerView() {
  const today = todayStr()
  const [viewDate, setViewDate] = useState<string>(today)
  const { dayBlocks, setBlock, setMemo } = usePlanner(viewDate)
  const { labels } = useActivityLabels()
  const [selected, setSelected] = useState<ActivityType>('study')
  const isDragging = useRef(false)
  const dragFill = useRef<ActivityType | null>(null)
  const [editingDate, setEditingDate] = useState(false)
  const dateInputRef = useRef<HTMLInputElement>(null)

  const isToday = viewDate === today
  const canGoNext = viewDate < today
  const goPrev = () => setViewDate(d => shiftDate(d, -1))
  const goNext = () => { if (canGoNext) setViewDate(d => shiftDate(d, 1)) }
  const goToday = () => setViewDate(today)

  const handleDateLabelClick = () => {
    setEditingDate(true)
    setTimeout(() => dateInputRef.current?.showPicker?.(), 0)
  }

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    if (val && val <= today) setViewDate(val)
    setEditingDate(false)
  }

  const handleDateBlur = () => setEditingDate(false)

  const handleMouseDown = (time: string, e: React.MouseEvent) => {
    e.preventDefault()
    isDragging.current = true
    if (dayBlocks.actual[time] === selected) {
      dragFill.current = null
      setBlock(time, null)
    } else {
      dragFill.current = selected
      setBlock(time, selected)
    }
  }

  const handleMouseEnter = (time: string) => {
    if (!isDragging.current) return
    setBlock(time, dragFill.current)
  }

  const stopDrag = () => { isDragging.current = false }

  const stats = ACTIVITIES.map(a => {
    const mins = Object.values(dayBlocks.actual).filter(v => v === a.id).length * 10
    return { ...a, label: labels[a.id], mins }
  }).filter(s => s.mins > 0)

  return (
    <div className="planner" onMouseUp={stopDrag} onMouseLeave={stopDrag}>
      <div className="planner-date-nav">
        <button className="planner-date-btn" onClick={goPrev}>‹</button>
        {editingDate ? (
          <input
            ref={dateInputRef}
            type="date"
            className="planner-date-input"
            defaultValue={viewDate}
            max={today}
            onChange={handleDateChange}
            onBlur={handleDateBlur}
            autoFocus
          />
        ) : (
          <button
            className={`planner-date-label${isToday ? ' today' : ''}`}
            onClick={handleDateLabelClick}
            title="날짜 선택"
          >
            {isToday ? '오늘' : formatShortDate(viewDate)}
          </button>
        )}
        <button className="planner-date-btn" onClick={goNext} disabled={!canGoNext}>›</button>
      </div>

      <div className="planner-palette">
        {ACTIVITIES.map(a => (
          <button
            key={a.id}
            className={`planner-palette-btn${selected === a.id ? ' active' : ''}`}
            style={{ '--act-color': a.color } as React.CSSProperties}
            onClick={() => setSelected(a.id)}
          >
            {labels[a.id]}
          </button>
        ))}
      </div>

      <div className="planner-grid">
        {HOURS.map(h => (
          <div key={h} className="planner-hour-row">
            <span className="planner-hour-label">{h}</span>
            <div className="planner-block-row">
              {MINUTES.map(m => {
                const key = timeKey(h, m)
                const actId = dayBlocks.actual[key]
                const defaultId = DEFAULT_PLAN[key]
                const displayId = actId ?? defaultId
                const isDefault = !actId && !!defaultId
                const act = displayId ? ACTIVITIES.find(a => a.id === displayId) : undefined
                return (
                  <div
                    key={m}
                    className={`planner-block${displayId ? ' filled' : ''}${isDefault ? ' default' : ''}`}
                    style={act ? (isDefault
                      ? { backgroundColor: `${act.color}30` }
                      : { backgroundColor: act.color }
                    ) : undefined}
                    onMouseDown={(e) => handleMouseDown(key, e)}
                    onMouseEnter={() => handleMouseEnter(key)}
                  />
                )
              })}
            </div>
            <input
              type="text"
              className="planner-memo"
              value={dayBlocks.memos?.[String(h).padStart(2, '0')] ?? ''}
              onChange={(e) => setMemo(h, e.target.value)}
              placeholder=""
              maxLength={40}
            />
          </div>
        ))}
      </div>

      {stats.length > 0 && (
        <div className="planner-stats">
          {stats.map(s => (
            <div key={s.id} className="planner-stat">
              <span className="planner-stat-dot" style={{ background: s.color }} />
              <span className="planner-stat-name">{s.label}</span>
              <span className="planner-stat-time">{fmtMins(s.mins)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
