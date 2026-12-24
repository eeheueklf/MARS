import { DragEvent as ReactDragEvent, PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Todo, TODO_DRAG_TYPE, offFocus } from '../types/todo'
import { AllDayChip, isTodoDrag } from './TimeGrid'
import { useDayDrag } from './useDayDrag'
import { DayCard, DayCardItem } from './DayCard'
import { TokenTag, tokenInfo, typicalOutput } from './TokenTag'
import type { UsageByDay } from '../../../shared/claude'
import { useWeekStart } from '../hooks/useSettings'
import { DRAFT_ID, GAP_ID, Draft, DropTarget, Landed, weekdayHeads, buildDays, chipJoin, chipRun, coveredMinutes, isWorkBlock, landClass, lastDayOf, stretchTo, timeRange, withDraft } from './model'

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

  // 칸 옆에 펼친 그날 목록 — '+N개'는 그날 전부, 머리줄의 숫자는 작업만
  const [card, setCard] = useState<{ day: string; works: boolean; opener: HTMLElement } | null>(null)
  const toggleCard = (day: string, works: boolean, opener: HTMLElement) =>
    setCard(c => c?.day === day && c.works === works ? null : { day, works, opener })
  useEffect(() => setCard(null), [days])
  // 카드를 닫으려고 누른 것이 그 자리에 새 일정을 만들지 않게, 닫은 누름을 적어 둔다
  const closedBy = useRef<number | undefined>(undefined)
  const closeCard = () => { closedBy.current = window.event?.timeStamp; setCard(null) }

  // 종일 일정 → 시간 일정 → 할 일 → 시간표에 올려 둔 할 일. 끝낸 작업이 둘 이상이면 칸에 적지 않고 머리줄의 숫자에 모은다
  const itemsOf = (d: string) => {
    const { allDay, timed } = dayData[d]
    const isEvent = (t: Todo) => t.kind === 'event'
    // 자정을 넘기는 일정은 시작한 날에만 적는다
    const own = timed.filter(ev => !ev.tail)
    const timedItems = own.map(ev => ({ todo: ev.todo, time: timeRange(ev.from, ev.to) }))
    const items: DayCardItem[] = [
      ...allDay.filter(isEvent).map(todo => ({ todo })),
      ...timedItems.filter(i => isEvent(i.todo)),
      ...allDay.filter(t => !isEvent(t)).map(todo => ({ todo })),
      ...timedItems.filter(i => !isEvent(i.todo)),
    ]
    const works = own.filter(ev => isWorkBlock(ev.todo))
    if (works.length < 2) return { items, rows: items, works: [], minutes: 0 }
    const workIds = new Set(works.map(w => w.todo.id))
    return {
      items,
      rows: items.filter(i => !workIds.has(i.todo.id)),
      works: items.filter(i => workIds.has(i.todo.id)),
      minutes: coveredMinutes(works),
    }
  }
  const notGap = (i: DayCardItem) => !i.todo.id.startsWith(GAP_ID)

  const somethingOpen = !!selectedId || !!draft
  const onCellPointerDown = (e: ReactPointerEvent, day: string) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return
    if (closedBy.current === e.timeStamp) return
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
          const { rows, works, minutes } = itemsOf(d)
          const overflow = rows.length > fit
          const shown = overflow ? rows.slice(0, fit - 1) : [...rows]
          // 입력 중인 새 일정은 잘리지 않게
          const draftItem = rows.find(i => i.todo.id === DRAFT_ID)
          if (draftItem && !shown.includes(draftItem)) shown.unshift(draftItem)
          const hidden = rows.filter(i => notGap(i) && !shown.includes(i)).length
          // 묶은 작업은 날마다 되풀이되어 일정을 가린다 — 칸 본문 대신 머리줄의 토큰 옆에 어림한 시간만 옅게 적는다.
          // 마우스를 올리면 개수와 정확한 시간이 보이고, 누르면 목록이 뜬다
          const tokens = tokenInfo(usage[d], typical)
          const workLabel = `${L.cal.workCount(works.length)} · ${L.date.duration(minutes)}`
          const workTime = L.date.duration(minutes < 60 ? minutes : Math.round(minutes / 60) * 60)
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
                {works.length > 0 ? (
                  <button
                    className={`cal-token-tag quiet cal-month-works${tokens?.level ?? ''}${works.some(w => w.todo.id === selectedId) ? ' selected' : ''}`}
                    title={tokens ? `${workLabel}\n${tokens.title}` : workLabel}
                    aria-label={tokens ? `${workLabel}, ${L.tokens.output} ${tokens.text}` : workLabel}
                    aria-haspopup="dialog"
                    aria-expanded={card?.day === d && card.works}
                    onClick={e => toggleCard(d, true, e.currentTarget)}
                  >
                    {tokens ? <>{tokens.text}<span> · {workTime}</span></> : workTime}
                  </button>
                ) : <TokenTag usage={usage[d]} typical={typical} quiet />}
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
              {hidden > 0 && (
                <button className="cal-month-more" aria-haspopup="dialog" aria-expanded={card?.day === d && !card.works} onClick={e => toggleCard(d, false, e.currentTarget)}>
                  {L.cal.more(hidden)}
                </button>
              )}
            </div>
          )
        })}
      </div>
      {card && dayData[card.day] && (() => {
        const { items, works } = itemsOf(card.day)
        return (
          <DayCard
            key={`${card.day}-${card.works}`}
            day={card.day}
            opener={card.opener}
            items={card.works && works.length ? works : items.filter(notGap)}
            selectedId={selectedId}
            focusColor={focusColor}
            onSelect={onSelect}
            onUpdate={onUpdate}
            onOpenDay={onOpenDay}
            onClose={closeCard}
          />
        )
      })()}
    </div>
  )
}
