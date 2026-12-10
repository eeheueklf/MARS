import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Todo, EVENT_COLORS, DEFAULT_EVENT_COLOR as DEFAULT_COLOR, colorKey, shownColor } from '../types/todo'
import { parseTime, formatMinutes, addDays, daysBetween } from '../utils/date'
import { VIEW_ONLY } from '../hooks/useRecords'


interface Props {
  todo: Todo
  onChange: (patch: Partial<Todo>) => void
  onDelete: () => void
  onClose: () => void
}

// <input type="time"> 은 24:00 을 못 보여 주므로 23:59 로 표시
const timeInputValue = (t: string) => (t === '24:00' ? '23:59' : t)

export function EventPanel({ todo, onChange, onDelete, onClose }: Props) {
  // 항목마다 새로 만들어진다 (CalendarApp 이 key 로 구분) — 제목 입력은 그 항목의 것만 들고 있다
  const [title, setTitleState] = useState(todo.text)
  // 가장 최근 입력 — 다시 그려지기 전에도 최신 (Esc 로 되돌린 직후의 blur, 패널이 닫힐 때)
  const titleRef = useRef(todo.text)
  const setTitle = (v: string) => { titleRef.current = v; setTitleState(v) }
  useEffect(() => setTitle(todo.text), [todo.text])

  const commitTitle = () => {
    const v = titleRef.current.trim()
    if (v && v !== todo.text) onChange({ text: v })
    else setTitle(todo.text)
  }
  // 달력의 빈 곳을 눌러 패널을 닫으면 입력칸이 blur 없이 사라진다 — 고치던 제목을 닫힐 때 저장한다
  const commitRef = useRef(commitTitle)
  commitRef.current = commitTitle
  useEffect(() => () => commitRef.current(), [])

  const date = todo.date!
  const allDay = !todo.start
  const isEvent = todo.kind === 'event'
  const activeColor = colorKey(todo)
  const start = todo.start ? parseTime(todo.start) : 9 * 60
  const end = todo.end ? parseTime(todo.end) : start + 60

  // 날짜를 옮겨도 여러 날 일정의 길이는 유지
  const changeDate = (d: string) => {
    if (!d) return
    const span = todo.endDate ? daysBetween(date, todo.endDate) : 0
    onChange({ date: d, endDate: span > 0 ? addDays(d, span) : undefined })
  }

  // 시작을 바꾸면 길이를 유지한 채 끝도 같이 민다
  const changeStart = (v: string) => {
    if (!v) return
    const s = parseTime(v)
    onChange({ start: v, end: formatMinutes(Math.min(s + (end - start), 24 * 60)) })
  }

  const changeEnd = (v: string) => {
    if (!v || parseTime(v) <= start) return
    onChange({ end: v })
  }

  const toggleAllDay = () => {
    if (allDay) onChange({ start: '09:00', end: '10:00', endDate: undefined })
    else onChange({ start: undefined, end: undefined })
  }

  return (
    <aside className="cal-panel" onPointerDown={e => e.stopPropagation()}>
      <div className="cal-panel-head">
        <button className="cal-icon-btn" onClick={onClose} title={L.common.close}>×</button>
      </div>

      {/* 보기 전용이면 내용은 읽기만 (닫기 버튼은 밖에 둔다) */}
      <fieldset className="cal-panel-fields" disabled={VIEW_ONLY}>
      <input
        className="cal-panel-title"
        value={title}
        placeholder={L.event.title}
        onChange={e => setTitle(e.target.value)}
        onBlur={commitTitle}
        onKeyDown={e => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') { setTitle(todo.text); (e.target as HTMLInputElement).blur() }
        }}
      />

      <div className="cal-panel-row">
        <span className="cal-panel-label">{L.common.allDay}</span>
        <label className="cal-switch">
          <input type="checkbox" checked={allDay} onChange={toggleAllDay} />
          <span />
        </label>
      </div>

      <div className="cal-panel-row">
        <span className="cal-panel-label">{allDay && isEvent ? L.event.start : L.common.date}</span>
        <input type="date" className="cal-panel-input" value={date} onChange={e => changeDate(e.target.value)} />
      </div>

      {/* 여러 날로 늘리는 건 일정만 — 할 일은 하루짜리 */}
      {allDay ? isEvent && (
        <div className="cal-panel-row">
          <span className="cal-panel-label">{L.event.end}</span>
          <input
            type="date"
            className="cal-panel-input"
            min={date}
            value={todo.endDate ?? date}
            onChange={e => {
              const v = e.target.value
              if (v) onChange({ endDate: v > date ? v : undefined })
            }}
          />
        </div>
      ) : (
        <div className="cal-panel-row">
          <span className="cal-panel-label">{L.common.time}</span>
          <input type="time" step={900} className="cal-panel-input" value={timeInputValue(formatMinutes(start))} onChange={e => changeStart(e.target.value)} />
          <span className="cal-panel-dash">–</span>
          <input type="time" step={900} className="cal-panel-input" value={timeInputValue(formatMinutes(end))} onChange={e => changeEnd(e.target.value)} />
        </div>
      )}

      {/* 색 — 일정은 늘 하나(고르지 않으면 첫 색), 시간을 잡은 할 일은 고른 색을 다시 누르면 회색으로 */}
      {(isEvent || !allDay) && <div className="cal-panel-row">
        <span className="cal-panel-label">{L.common.color}</span>
        <div className="cal-swatches">
          {EVENT_COLORS.map(c => (
            <button
              key={c}
              className={`cal-swatch${activeColor === c ? ' active' : ''}`}
              style={{ background: shownColor(c) }}
              onClick={() => onChange({ color: c === (isEvent ? DEFAULT_COLOR : activeColor) ? undefined : c })}
              aria-label={L.event.colorOf(c)}
            />
          ))}
        </div>
      </div>}

      </fieldset>

      <button className="cal-panel-delete" onClick={onDelete}>{isEvent ? L.event.deleteEvent : L.event.deleteTodo}</button>
    </aside>
  )
}
