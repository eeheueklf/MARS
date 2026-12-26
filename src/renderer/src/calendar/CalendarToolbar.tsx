import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { usePalette } from '../hooks/usePalette'
import type { Every, Scope } from '../../../shared/repeat'
import { RepeatPicker } from './RepeatPicker'
import { RangePicker } from './RangePicker'
import { ItemsPicker } from './ItemsPicker'
import { GoalPicker } from './GoalPicker'
import { TimeFields } from './TimeFields'
import { lastDayOf } from './model'
import type { Goal } from '../types/goal'
import { Todo, EVENT_COLORS, DEFAULT_EVENT_COLOR, TASK_COLOR, colorKey, shownColor } from '../types/todo'

interface Props {
  item?: Todo                       // 선택한 일정·할 일 — 없으면 시각·종일·삭제는 그리지 않는다
  drawColor: string                 // 다음에 그릴 일정의 색
  focusColor: string | null         // 걸러 보는 색 — 이 색만 또렷하게 (없으면 모두)
  onDrawColor: (color: string) => void
  onFocusColor: (color: string | null) => void  // 켜면 그리는 색도 그 색이 된다
  viewOnly: boolean                 // 보기 전용 — 색 줄만 그린다 (걸러 보기)
  onChange: (patch: Partial<Todo>) => void
  onDday: (on: boolean) => void     // 사이드바에 며칠 남았는지 보이기 (반복 일정이면 범위와 상관없이 모두)
  onEvery: (every: Every | undefined) => void
  onUntil: (until: string | undefined) => void  // 반복이 끝나는 날
  goals: Goal[]                     // 로드맵의 목표 — 없으면 목표 버튼을 그리지 않는다
  onGoal: (id: string | undefined) => void
  onProjectGoal: (project: string, id: string | undefined) => void  // 그 프로젝트의 작업을 모두 이 목표로
  scope: Scope                      // 반복 일정이면 고치고 지울 범위
  onScope: (scope: Scope) => void
  onDelete: () => void
}

// 달력 아래쪽에 띄운 막대 — 색을 모두 늘어놓고 그 옆에 지금 색의 이름을 적고 (선택한 일정의 색, 없으면 다음에 그릴 일정의 색), 선택한 일정의 시각·종일·삭제를 여기서 한다.
// 선택한 것이 없을 때 색을 누르면 그 색으로 그리게 된다. 옆의 깔때기 버튼을 켜면 달력도 그 색만 또렷하게 걸러 본다.
// 제목은 블록을 두 번 눌러 그 자리에서 고친다 (확정한 코딩 작업은 오른쪽 '작업' 칸에서도). 보기 전용이면 색 줄만 그려 걸러 보는 데 쓴다.
export function CalendarToolbar({ item, drawColor, focusColor, onDrawColor, onFocusColor, viewOnly, onChange, onDday, onEvery, onUntil, goals, onGoal, onProjectGoal, scope, onScope, onDelete }: Props) {
  const { nameOf, labelOf } = usePalette()
  const isEvent = item?.kind === 'event'
  const allDay = !!item && !item.start
  // 색은 일정, 그리고 시간을 잡은 할 일에만 있다
  const colorable = viewOnly || !item || isEvent || !allDay
  const activeColor = item ? colorKey(item) : drawColor

  // 색 — 늘 하나. 기본 색(일정은 둘째 색, 시간을 잡은 할 일은 첫 색)을 고르면 '고르지 않음'으로 둔다
  const pickColor = (c: string) => {
    if (viewOnly) onFocusColor(focusColor === c ? null : c)
    else if (!item) onDrawColor(c)
    else onChange({ color: c === (isEvent ? DEFAULT_EVENT_COLOR : TASK_COLOR) ? undefined : c })
  }

  const toggleAllDay = () => {
    if (!item) return
    if (allDay) onChange({ start: '09:00', end: '10:00', endDate: undefined })
    else onChange({ start: undefined, end: undefined })
  }

  return (
    <div className="cal-bar" onPointerDown={e => e.stopPropagation()}>
      <div className={`cal-swatches${focusColor ? ' focusing' : ''}`} title={viewOnly ? L.toolbar.focusColor : item ? L.toolbar.itemColor : L.toolbar.drawColor}>
        {EVENT_COLORS.map(c => (
          <button
            key={c}
            className={`cal-swatch${activeColor === c ? ' active' : ''}${focusColor === c ? ' focus' : ''}`}
            aria-pressed={activeColor === c}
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
      {!viewOnly && !item && (
        <button
          className={`cal-bar-btn${focusColor ? ' active' : ''}`}
          onClick={() => onFocusColor(focusColor ? null : drawColor)}
          aria-pressed={!!focusColor}
          title={L.toolbar.focusColor}
          aria-label={L.toolbar.focusColor}
        ><Icon name="filter" /></button>
      )}
      {!viewOnly && item && <>
      <span className="cal-bar-sep" />

      {item.start && <TimeFields key={item.id} item={{ start: item.start, end: item.end }} onChange={onChange} />}

      {isEvent && allDay && (
        <RangePicker key={item.id} start={item.date!} end={lastDayOf(item)!} onChange={(date, end) => onChange({ date, endDate: end > date ? end : undefined })} />
      )}

      <button
        className={`cal-bar-btn cal-bar-text${allDay ? ' active' : ''}`}
        onClick={toggleAllDay}
        aria-pressed={allDay}
      >
        {L.common.allDay}
      </button>

      {isEvent && (
        <button
          className={`cal-bar-btn cal-bar-text${item.dday ? ' active' : ''}`}
          onClick={() => onDday(!item.dday)}
          aria-pressed={!!item.dday}
          title={item.dday ? L.toolbar.ddayOff : L.toolbar.ddayOn}
        >
          {L.dday.title}
        </button>
      )}

      {isEvent && <ItemsPicker items={item.items ?? []} onChange={items => onChange({ items })} />}

      {isEvent && <RepeatPicker item={item} onEvery={onEvery} onUntil={onUntil} />}
      {item.every && (
        <select
          className="cal-bar-btn cal-bar-text cal-bar-select"
          value={scope}
          onChange={e => onScope(e.target.value as Scope)}
          title={L.repeat.scopeTitle}
          aria-label={L.repeat.scopeTitle}
        >
          {(['one', 'after', 'all'] as const).map(v => <option key={v} value={v}>{L.repeat.scope[v]}</option>)}
        </select>
      )}

      <GoalPicker key={`goal:${item.id}`} item={item} goals={goals} onGoal={onGoal} onProjectGoal={onProjectGoal} />

      <button className="cal-bar-btn cal-bar-delete" onClick={onDelete} title={isEvent ? L.event.deleteEvent : L.event.deleteTodo} aria-label={isEvent ? L.event.deleteEvent : L.event.deleteTodo}>
        <Icon name="trash" />
      </button>
      </>}
    </div>
  )
}
