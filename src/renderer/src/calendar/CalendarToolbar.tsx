import { L } from '../i18n'
import { usePalette } from '../hooks/usePalette'
import { TimeFields } from './TimeFields'
import { Todo, EVENT_COLORS, DEFAULT_EVENT_COLOR, TASK_COLOR, colorKey, shownColor } from '../types/todo'

interface Props {
  item?: Todo                       // 선택한 일정·할 일 — 없으면 시각·종일·삭제는 그리지 않는다
  drawColor: string                 // 다음에 그릴 일정의 색
  focusColor: string | null         // 걸러 보는 색 — 이 색만 또렷하게 (없으면 모두)
  onFocusColor: (color: string | null) => void  // 켜면 그리는 색도 그 색이 된다
  viewOnly: boolean                 // 보기 전용 — 색 줄만 그린다 (걸러 보기)
  onChange: (patch: Partial<Todo>) => void
  onDelete: () => void
}

const TRASH = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v3.5M9.2 7v3.5" />
  </svg>
)

// 달력 아래쪽에 띄운 막대 — 색을 모두 늘어놓고 그 옆에 지금 색의 이름을 적고 (선택한 일정의 색, 없으면 다음에 그릴 일정의 색), 선택한 일정의 시각·종일·삭제를 여기서 한다.
// 선택한 것이 없을 때 색을 누르면 그 색으로 그리게 되고, 달력도 그 색만 또렷하게 걸러 본다 — 같은 색을 다시 누르면 모두 보인다.
// 제목은 블록을 두 번 눌러 그 자리에서 고친다. 보기 전용이면 색 줄만 그려 걸러 보는 데 쓴다.
export function CalendarToolbar({ item, drawColor, focusColor, onFocusColor, viewOnly, onChange, onDelete }: Props) {
  const { nameOf, labelOf } = usePalette()
  const isEvent = item?.kind === 'event'
  const allDay = !!item && !item.start
  // 색은 일정, 그리고 시간을 잡은 할 일에만 있다
  const colorable = viewOnly || !item || isEvent || !allDay
  const activeColor = item ? colorKey(item) : drawColor

  // 색 — 늘 하나. 기본 색(일정은 둘째 색, 시간을 잡은 할 일은 첫 색)을 고르면 '고르지 않음'으로 둔다
  const pickColor = (c: string) => {
    if (!item || viewOnly) onFocusColor(focusColor === c ? null : c)
    else onChange({ color: c === (isEvent ? DEFAULT_EVENT_COLOR : TASK_COLOR) ? undefined : c })
  }

  const toggleAllDay = () => {
    if (!item) return
    if (allDay) onChange({ start: '09:00', end: '10:00', endDate: undefined })
    else onChange({ start: undefined, end: undefined })
  }

  return (
    <div className="cal-bar" onPointerDown={e => e.stopPropagation()}>
      <div className={`cal-swatches${focusColor ? ' focusing' : ''}`} title={item && !viewOnly ? L.toolbar.itemColor : L.toolbar.drawColor}>
        {EVENT_COLORS.map(c => (
          <button
            key={c}
            className={`cal-swatch${activeColor === c ? ' active' : ''}${focusColor === c ? ' focus' : ''}`}
            aria-pressed={focusColor === c}
            style={{ background: shownColor(c) }}
            disabled={!colorable}
            onClick={() => pickColor(c)}
            title={labelOf(c)}
            aria-label={labelOf(c)}
          />
        ))}
      </div>
      {/* 지금 색의 이름 (설정에서 붙인 것) — 이름을 붙이지 않은 색, 시간 없는 할 일이면 비운다 */}
      {activeColor && nameOf(activeColor) && <span className="cal-bar-color-name">{nameOf(activeColor)}</span>}
      {!viewOnly && item && <>
      <span className="cal-bar-sep" />

      {item.start && <TimeFields key={item.id} item={{ start: item.start, end: item.end }} onChange={onChange} />}

      <button
        className={`cal-bar-btn cal-bar-text${allDay ? ' active' : ''}`}
        onClick={toggleAllDay}
        aria-pressed={allDay}
      >
        {L.common.allDay}
      </button>

      <button className="cal-bar-btn cal-bar-delete" onClick={onDelete} title={isEvent ? L.event.deleteEvent : L.event.deleteTodo}>
        {TRASH}
      </button>
      </>}
    </div>
  )
}
