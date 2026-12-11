import { useState, useRef } from 'react'
import { L } from '../i18n'
import { ActivityType, ACTIVITIES, plannerToBlocks } from '../types/planner'
import { Todo, shownColor } from '../types/todo'
import type { Planner } from '../hooks/usePlanner'
import { todayStr, formatShortDate, addDays } from '../utils/date'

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

interface Props {
  planner: Planner                 // 플래너 기록 — 시간표의 '플래너 칠하기'와 같이 쓴다
  date: string                     // 캘린더 기준일
  onDate: (date: string) => void   // 캘린더 기준일 바꾸기
  onExport: (blocks: Todo[]) => number  // 달력에 블록 넣기 — 새로 들어간 개수
}

// 날짜는 캘린더를 따른다 — 여기서 넘기면 캘린더도 같이 넘어간다
export function PlannerView({ planner, date, onDate, onExport }: Props) {
  const { data } = planner
  const dayBlocks = data[date] ?? { actual: {}, memos: {} }
  const setBlock = (time: string, activity: ActivityType | null) => planner.setBlocks(date, [time], activity)
  const setMemo = (hour: number, text: string) => planner.setMemo(date, hour, text)
  const [exported, setExported] = useState<number | null>(null)  // 방금 달력으로 옮긴 개수
  const [selected, setSelected] = useState<ActivityType>('study')
  const isDragging = useRef(false)
  const dragFill = useRef<ActivityType | null>(null)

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
    return { ...a, mins }
  }).filter(s => s.mins > 0)

  return (
    <div className="planner" onMouseUp={stopDrag} onMouseLeave={stopDrag}>
      <div className="planner-date-nav">
        <button className="planner-date-btn" onClick={() => onDate(addDays(date, -1))}>‹</button>
        <span className="planner-date-label">{date === todayStr() ? L.common.today : formatShortDate(date)}</span>
        <button className="planner-date-btn" onClick={() => onDate(addDays(date, 1))}>›</button>
      </div>

      <div className="planner-palette">
        {ACTIVITIES.map(a => (
          <button
            key={a.id}
            className={`planner-palette-btn${selected === a.id ? ' active' : ''}`}
            style={{ '--act-color': shownColor(a.color) } as React.CSSProperties}
            onClick={() => setSelected(a.id)}
          >
            {L.activities[a.id]}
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
                const act = actId ? ACTIVITIES.find(a => a.id === actId) : undefined
                return (
                  <div
                    key={m}
                    className={`planner-block${actId ? ' filled' : ''}`}
                    style={act ? { backgroundColor: shownColor(act.color) } : undefined}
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
              readOnly={!!window.api.viewFolder}
              maxLength={40}
            />
          </div>
        ))}
      </div>

      {stats.length > 0 && (
        <div className="planner-stats">
          {stats.map(s => (
            <div key={s.id} className="planner-stat">
              <span className="planner-stat-dot" style={{ background: shownColor(s.color) }} />
              <span className="planner-stat-name">{L.activities[s.id]}</span>
              <span className="planner-stat-time">{fmtMins(s.mins)}</span>
            </div>
          ))}
        </div>
      )}

      {!window.api.viewFolder && (
        <div className="planner-export">
          <button
            className="settings-btn"
            onClick={() => setExported(onExport(plannerToBlocks(data, L.activities)))}
            title={L.planner.exportTitle}
          >
            {L.planner.exportAll}
          </button>
          {exported !== null && (
            <span className="planner-export-result">
              {exported > 0 ? L.planner.exported(exported) : L.planner.exportNone}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
