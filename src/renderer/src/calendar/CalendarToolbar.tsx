import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Todo, EVENT_COLORS, DEFAULT_EVENT_COLOR, colorKey, markColor, shownColor } from '../types/todo'
import { ACTIVITIES, ActivityType } from '../types/planner'
import { parseTime, formatMinutes, addDays, daysBetween } from '../utils/date'
import { whenLabel } from './model'
import type { Tool } from './TimeGrid'

interface Props {
  tool: Tool
  onTool: (tool: Tool) => void
  item?: Todo                       // 선택한 일정·할 일 — 없으면 종일·삭제는 흐리게, 날짜·시간은 숨긴다
  drawColor: string                 // 다음에 그릴 일정의 색
  onDrawColor: (color: string) => void
  activity: ActivityType            // 칠하는 도구로 칠할 활동
  onActivity: (activity: ActivityType) => void
  onChange: (patch: Partial<Todo>) => void
  onDelete: () => void
}

const icon = (path: string) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={path} />
  </svg>
)
const TOOLS: Array<{ id: Tool; icon: JSX.Element }> = [
  { id: 'select', icon: icon('M3.5 2.5l3.6 10 1.6-4.2 4.2-1.6z') },
  { id: 'draw', icon: icon('M3 3.5h10v9H3zM8 6v4M6 8h4') },
  { id: 'paint', icon: icon('M10.5 2.5l3 3-6 6-3.5.5.5-3.5zM3 14h10') },
]
const TRASH = icon('M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v3.5M9.2 7v3.5')

// <input type="time"> 은 24:00 을 못 보여 주므로 23:59 로 표시
const timeInputValue = (t: string) => (t === '24:00' ? '23:59' : t)

// 달력 아래쪽에 띄운 막대 — 도구(선택·일정 그리기·플래너 칠하기)를 고르고, 선택한 일정의 색·종일·날짜와 시간·삭제를 여기서 한다.
// 제목은 블록을 두 번 눌러 그 자리에서 고친다. 보기 전용이면 CalendarApp 이 그리지 않는다.
export function CalendarToolbar({ tool, onTool, item, drawColor, onDrawColor, activity, onActivity, onChange, onDelete }: Props) {
  const [open, setOpen] = useState<'color' | 'when' | null>(null)  // 막대 위로 펼친 것
  const ref = useRef<HTMLDivElement>(null)
  const painting = tool === 'paint'

  // 다른 항목을 고르거나 도구를 바꾸면, 그리고 막대 밖을 누르면 접는다
  useEffect(() => setOpen(null), [item?.id, tool])
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null) }
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open])
  const toggle = (which: 'color' | 'when') => setOpen(o => (o === which ? null : which))

  const isEvent = item?.kind === 'event'
  const allDay = !!item && !item.start
  // 색은 일정, 그리고 시간을 잡은 할 일에만 있다
  const colorable = !item || isEvent || !allDay
  const activeColor = item ? colorKey(item) : drawColor
  const activityColor = shownColor(ACTIVITIES.find(a => a.id === activity)!.color)

  // 색 — 일정은 늘 하나(첫 색을 고르면 '고르지 않음'), 시간을 잡은 할 일은 고른 색을 다시 누르면 회색으로
  const pickColor = (c: string) => {
    if (!item) onDrawColor(c)
    else onChange({ color: c === (isEvent ? DEFAULT_EVENT_COLOR : activeColor) ? undefined : c })
    setOpen(null)
  }

  const toggleAllDay = () => {
    if (!item) return
    if (allDay) onChange({ start: '09:00', end: '10:00', endDate: undefined })
    else onChange({ start: undefined, end: undefined })
  }

  return (
    <div className="cal-bar" ref={ref} onPointerDown={e => e.stopPropagation()}>
      <div className="cal-bar-tools">
        {TOOLS.map(t => (
          <button
            key={t.id}
            className={`cal-bar-btn${tool === t.id ? ' active' : ''}`}
            onClick={() => onTool(t.id)}
            title={L.toolbar[t.id]}
            aria-pressed={tool === t.id}
          >
            {t.icon}
          </button>
        ))}
      </div>
      <span className="cal-bar-sep" />

      {/* 색 칸 — 칠하는 도구일 때는 플래너의 활동(이름을 같이 적어 일정 색과 구분), 그 밖에는 일정 색 */}
      <div className="cal-bar-anchor">
        <button
          className={`cal-bar-btn cal-bar-color${painting ? ' paint' : ''}`}
          disabled={!painting && !colorable}
          onClick={() => toggle('color')}
          title={painting ? L.toolbar.paintColor : item ? L.toolbar.itemColor : L.toolbar.drawColor}
        >
          <span className="cal-bar-dot" style={{ background: painting ? activityColor : item ? markColor(item) : shownColor(drawColor) }} />
          {painting && <span>{L.activities[activity]}</span>}
        </button>
        {open === 'color' && (painting ? (
          <div className="cal-bar-pop cal-bar-activities">
            {ACTIVITIES.map(a => (
              <button
                key={a.id}
                className={`cal-bar-btn cal-bar-color paint${a.id === activity ? ' active' : ''}`}
                onClick={() => { onActivity(a.id); setOpen(null) }}
              >
                <span className="cal-bar-dot" style={{ background: shownColor(a.color) }} />
                <span>{L.activities[a.id]}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="cal-bar-pop cal-swatches">
            {EVENT_COLORS.map(c => (
              <button
                key={c}
                className={`cal-swatch${activeColor === c ? ' active' : ''}`}
                style={{ background: shownColor(c) }}
                onClick={() => pickColor(c)}
                aria-label={L.event.colorOf(c)}
              />
            ))}
          </div>
        ))}
      </div>

      <button
        className={`cal-bar-btn cal-bar-text${allDay ? ' active' : ''}`}
        disabled={!item}
        onClick={toggleAllDay}
        aria-pressed={allDay}
      >
        {L.common.allDay}
      </button>

      {item && (
        <div className="cal-bar-anchor">
          <button className="cal-bar-btn cal-bar-text cal-bar-when" onClick={() => toggle('when')} title={L.toolbar.when}>
            {whenLabel(item)}
          </button>
          {open === 'when' && <WhenFields todo={item} onChange={onChange} />}
        </div>
      )}

      <button className="cal-bar-btn cal-bar-delete" disabled={!item} onClick={onDelete} title={!item ? L.common.delete : isEvent ? L.event.deleteEvent : L.event.deleteTodo}>
        {TRASH}
      </button>
    </div>
  )
}

// 날짜·시간을 직접 입력 — 끌어서는 못 하는 것: 보이는 범위 밖의 날짜, 15분 단위가 아닌 시각, 여러 날 일정의 끝 날짜
function WhenFields({ todo, onChange }: { todo: Todo; onChange: (patch: Partial<Todo>) => void }) {
  const date = todo.date!
  const allDay = !todo.start
  const isEvent = todo.kind === 'event'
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

  return (
    <div className="cal-bar-pop cal-bar-when-fields">
      <label>
        <span className="cal-panel-label">{allDay && isEvent ? L.event.start : L.common.date}</span>
        <input type="date" className="cal-panel-input" value={date} onChange={e => changeDate(e.target.value)} />
      </label>
      {/* 여러 날로 늘리는 건 일정만 — 할 일은 하루짜리 */}
      {allDay ? isEvent && (
        <label>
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
        </label>
      ) : (
        <label>
          <span className="cal-panel-label">{L.common.time}</span>
          <input type="time" className="cal-panel-input" value={timeInputValue(formatMinutes(start))} onChange={e => changeStart(e.target.value)} />
          <span className="cal-panel-dash">–</span>
          <input type="time" className="cal-panel-input" value={timeInputValue(formatMinutes(end))} onChange={e => changeEnd(e.target.value)} />
        </label>
      )}
    </div>
  )
}
