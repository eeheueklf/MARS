import { DragEvent as ReactDragEvent, PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Todo, TODO_DRAG_TYPE, offFocus } from '../types/todo'
import { AllDayChip, isTodoDrag } from './TimeGrid'
import { useDayDrag } from './useDayDrag'
import { TokenTag, typicalOutput } from './TokenTag'
import type { UsageByDay } from '../../../shared/claude'
import { useWeekStart } from '../hooks/useSettings'
import { DRAFT_ID, Draft, DropTarget, Landed, weekdayHeads, buildDays, chipJoin, chipRun, landClass, lastDayOf, stretchTo, timeRange, withDraft } from './model'

const ROW_ITEM_H = 22   // .cal-chip 한 줄 + 간격 (CSS 와 맞출 것)
const CELL_HEAD_H = 30  // 날짜 숫자 줄

interface Props {
  days: string[]       // monthCells() — 7의 배수
  month: string        // 'YYYY-MM' — 다른 달 날짜는 흐리게
  todos: Todo[]
  today: string
  selectedId: string | null
  focusColor: string | null   // 걸러 보는 색 — 다른 색은 흐리게
  draft: Draft | null
  landed: Landed
  usage: UsageByDay   // Claude Code 날짜별 토큰 사용량
  onSelect: (id: string | null) => void
  onDraft: (draft: Draft | null) => void
  onCommitDraft: (text: string) => void
  onUpdate: (id: string, patch: Partial<Todo>) => void
  onOpenDay: (date: string) => void
  onMoveDays: (t: Todo, deltaDays: number) => void
  onStretch: (t: Todo, end: string) => void
  onDropTodo: (id: string, target: DropTarget) => void
}

export function MonthView({
  days, month, todos, today, selectedId, focusColor, draft, onSelect, onDraft, onCommitDraft, onUpdate, onOpenDay, onMoveDays, onStretch,
  onDropTodo, usage, landed,
}: Props) {
  // 할 일 목록에서 끌어오는 중 — 놓일 날짜 (시간은 그대로 두고 날짜만 옮긴다).
  // 오늘 칸은 받지 않는다 — 목록의 할 일은 이미 오늘 것이라 놓아도 달라지는 게 없다.
  const [listOver, setListOver] = useState<string | null>(null)
  const weekStart = useWeekStart()
  useEffect(() => {
    const clear = () => setListOver(null)
    window.addEventListener('dragend', clear)
    window.addEventListener('drop', clear)
    return () => {
      window.removeEventListener('dragend', clear)
      window.removeEventListener('drop', clear)
    }
  }, [])
  const onCellDragOver = (e: ReactDragEvent, day: string) => {
    if (!isTodoDrag(e)) return
    if (day === today) {
      if (listOver) setListOver(null)  // 앞 칸의 강조가 남지 않게
      return
    }
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (listOver !== day) setListOver(day)
  }
  const onCellDrop = (e: ReactDragEvent, day: string) => {
    if (!isTodoDrag(e) || day === today) return
    e.preventDefault()
    setListOver(null)
    onDropTodo(e.dataTransfer.getData(TODO_DRAG_TYPE), { date: day })
  }
  const chipDrag = useDayDrag(t => onSelect(t.id), onMoveDays, onStretch)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [bodyH, setBodyH] = useState(0)
  const rows = days.length / 7

  // 칸 높이에 들어가는 만큼만 보여 주고 나머지는 "+N개"
  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setBodyH(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fit = Math.max(1, Math.floor((bodyH / rows - CELL_HEAD_H) / ROW_ITEM_H))

  // 끝 날짜를 끌어 바꾸는 중인 종일 일정은 바꾼 모습으로 미리 그린다 (저장은 손을 뗄 때 한 번)
  const { stretchId, stretchEnd } = chipDrag
  const dayData = useMemo(() => {
    const list = stretchId ? todos.map(t => t.id === stretchId ? stretchTo(t, stretchEnd!) : t) : todos
    return buildDays(withDraft(list, draft), days)
  }, [todos, draft, days, stretchId, stretchEnd])
  const typical = useMemo(() => typicalOutput(usage), [usage])  // 평소 토큰 사용량 — 많이 쓴 날 강조의 기준

  const somethingOpen = !!selectedId || !!draft
  const onCellPointerDown = (e: ReactPointerEvent, day: string) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return
    if (somethingOpen) { onSelect(null); return }
    // 뒤이은 mousedown 이 방금 뜬 제목 입력칸의 포커스를 빼앗아 바로 취소되지 않게
    e.preventDefault()
    onDraft({ date: day })
  }

  return (
    <div className="cal-month">
      <div className="cal-month-head">
        {weekdayHeads(weekStart).map(w => <div key={w.dow} className={`cal-month-dow${w.dow === 0 ? ' sun' : ''}`}>{w.label}</div>)}
      </div>
      <div className="cal-month-body" ref={bodyRef} style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {days.map((d, di) => {
          const { allDay, timed } = dayData[d]
          // 종일 일정 → 시간 일정 → 할 일 → 시간표에 올려 둔 할 일
          const isEvent = (t: Todo) => t.kind === 'event'
          // 자정을 넘기는 일정은 시작한 날에만 적는다
          const timedItems = timed.filter(ev => !ev.tail).map(ev => ({ todo: ev.todo, time: timeRange(ev.from, ev.to) }))
          const items: Array<{ todo: Todo; time?: string }> = [
            ...allDay.filter(isEvent).map(todo => ({ todo })),
            ...timedItems.filter(i => isEvent(i.todo)),
            ...allDay.filter(t => !isEvent(t)).map(todo => ({ todo })),
            ...timedItems.filter(i => !isEvent(i.todo)),
          ]
          const overflow = items.length > fit
          const shown = overflow ? items.slice(0, fit - 1) : items
          // 입력 중인 새 일정은 잘리지 않게
          const draftItem = items.find(i => i.todo.id === DRAFT_ID)
          if (draftItem && !shown.includes(draftItem)) shown.unshift(draftItem)
          const dow = new Date(d + 'T00:00:00').getDay()
          return (
            <div
              key={d}
              data-day={d}
              className={`cal-month-cell${d.startsWith(month) ? '' : ' other'}${dow === 0 ? ' sun' : ''}${chipDrag.overDay === d || listOver === d ? ' drop-target' : ''}`}
              onDragOver={e => onCellDragOver(e, d)}
              onDrop={e => onCellDrop(e, d)}
              onPointerDown={e => onCellPointerDown(e, d)}
            >
              <div className="cal-month-cellhead">
                <TokenTag usage={usage[d]} typical={typical} />
                <button className={`cal-month-num${d === today ? ' today' : ''}`} onClick={() => onOpenDay(d)}>
                  {Number(d.slice(8))}
                </button>
              </div>
              {shown.map(({ todo, time }) => (
                <AllDayChip
                  key={todo.id}
                  todo={todo}
                  time={time}
                  join={chipJoin(todo, d, di % 7 === 0, di % 7 === 6)}
                  run={chipRun(todo, d, days[di - di % 7], days[di - di % 7 + 6])}
                  selected={todo.id === selectedId}
                  dim={offFocus(todo, focusColor)}
                  dragging={chipDrag.draggingId === todo.id}
                  landClass={landClass(landed, todo.id)}
                  onSelect={() => onSelect(todo.id)}
                  onGrab={e => chipDrag.start(e, todo, d)}
                  onStretch={lastDayOf(todo) === d ? e => chipDrag.startStretch(e, todo) : undefined}
                  onToggle={() => onUpdate(todo.id, { done: !todo.done })}
                  onRename={text => onUpdate(todo.id, { text })}
                  onCommitDraft={onCommitDraft}
                  onCancelDraft={() => onDraft(null)}
                />
              ))}
              {overflow && (
                <button className="cal-month-more" onClick={() => onOpenDay(d)}>
                  {L.cal.more(items.length - shown.length)}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
