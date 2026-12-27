import { useState } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { RepeatFields } from './RepeatPop'
import { Group } from './SettingsView'
import { type Todo, type TodoRepeat, eventColor } from '../types/todo'
import { makeRepeat, repeatList } from '../hooks/todoOps'
import { VIEW_ONLY } from '../hooks/useRecords'
import { repeatDetail } from '../calendar/model'
import { formatShortDate } from '../utils/date'

export interface RepeatActions {
  onAdd: (text: string, rule: TodoRepeat) => void
  onSave: (id: string, patch: Partial<Todo>) => void
  onRemove: (id: string) => void
  onOpenEvent: (event: Todo) => void  // 달력의 그 회차로 가기
}

interface Props extends RepeatActions {
  list: ReturnType<typeof repeatList>
  today: string
}

const NEW = 'new'

// 설정 안의 반복 관리 — 할 일은 줄을 펼쳐 고치고, 일정은 달력에서 고친다
export function RepeatsView({ list, today, onAdd, onSave, onRemove, onOpenEvent }: Props) {
  const [openId, setOpenId] = useState<string | null>(null)
  const close = () => setOpenId(null)
  const dayName = (d?: string) => !d ? L.repeat.over : d === today ? L.common.today : formatShortDate(d)

  return (
    <div className="settings-view">
      <Group title={L.common.todo}>
        {list.todos.map(({ todo, rule, next }) => openId === todo.id ? (
          <RepeatEdit
            key={todo.id}
            text={todo.text}
            rule={rule}
            today={today}
            onCancel={close}
            onSave={(text, changed) => {
              close()
              if (text !== todo.text || changed !== rule) onSave(todo.id, { text, ...(changed !== rule && { repeat: changed }) })
            }}
            onRemove={() => { close(); onRemove(todo.id) }}
          />
        ) : (
          <button key={todo.id} type="button" className="settings-row settings-link" disabled={VIEW_ONLY} aria-expanded={false} onClick={() => setOpenId(todo.id)}>
            <span className="settings-row-head">
              <span className="settings-row-title">{todo.text}</span>
              <span className="settings-row-control">{dayName(next)}<Icon name="right" /></span>
            </span>
            <span className="settings-row-desc">{repeatDetail(rule.every, rule.from, rule.days, rule.until)}</span>
          </button>
        ))}
        {!VIEW_ONLY && (openId === NEW ? (
          <RepeatEdit
            text=""
            rule={makeRepeat('day', today)}
            today={today}
            onCancel={close}
            onSave={(text, rule) => { close(); onAdd(text, rule) }}
          />
        ) : (
          <button type="button" className="settings-row settings-link settings-add" onClick={() => setOpenId(NEW)}>
            <Icon name="plus" />{L.repeat.addTodo}
          </button>
        ))}
      </Group>

      <Group title={L.repeat.events}>
        {list.events.map(ev => (
          <button key={ev.id} type="button" className="settings-row settings-link" onClick={() => onOpenEvent(ev)}>
            <span className="settings-row-head">
              <span className="cal-agenda-dot" style={{ background: eventColor(ev) }} />
              <span className="settings-row-title">{ev.text}</span>
              <span className="settings-row-control">{dayName(ev.date)}<Icon name="right" /></span>
            </span>
            <span className="settings-row-desc">
              {repeatDetail(ev.every!, ev.date!, ev.days, ev.until)}{ev.start && ` · ${ev.start}`}
            </span>
          </button>
        ))}
        {!list.events.length && <div className="settings-row"><div className="settings-row-desc">{L.repeat.noEvents}</div></div>}
      </Group>
    </div>
  )
}

function RepeatEdit({ text, rule, today, onCancel, onSave, onRemove }: {
  text: string
  rule: TodoRepeat
  today: string
  onCancel: () => void
  onSave: (text: string, rule: TodoRepeat) => void
  onRemove?: () => void
}) {
  const [name, setName] = useState(text)
  const [draft, setDraft] = useState(rule)
  const save = () => { if (name.trim()) onSave(name.trim(), draft) }

  return (
    <div
      className="settings-row settings-repeat-edit"
      onKeyDown={e => {
        if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
        e.stopPropagation()  // 설정까지 닫히지 않게
        onCancel()
      }}
    >
      <input
        autoFocus
        value={name}
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) save() }}
        placeholder={L.repeat.name}
        aria-label={L.repeat.name}
      />
      <RepeatFields rule={draft} today={today} onChange={r => r && setDraft(r)} />
      <div className="settings-repeat-foot">
        {onRemove && <button type="button" className="danger" onClick={onRemove}>{L.common.delete}</button>}
        <button type="button" className="cancel" onClick={onCancel}>{L.repeat.cancel}</button>
        <button type="button" className="primary" disabled={!name.trim()} onClick={save}>{L.repeat.save}</button>
      </div>
    </div>
  )
}
