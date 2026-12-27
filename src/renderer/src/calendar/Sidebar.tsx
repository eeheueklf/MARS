import { type ReactNode, useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { Note } from '../types/note'
import { useTodos } from '../hooks/useTodos'
import { useNotes } from '../hooks/useNotes'
import type { useWiki } from '../hooks/useWiki'
import { isRepeatDay, nextRepeatDay } from '../hooks/todoOps'
import type { TodoRepeat } from '../types/todo'
import type { Goal } from '../types/goal'
import type { GoalLink } from '../components/GoalPop'
import type { Deleted } from '../hooks/useUndo'
import { TodoList } from '../components/TodoList'
import { MemoView } from '../components/MemoView'
import { WikiView, useExpanded } from '../components/WikiView'
import { SideAdd, type SideKind } from '../components/SideAdd'
import { formatShortDate, todayStr } from '../utils/date'

// 검색에서 고른 것 — 메모나 노트면 그 묶음을 펼치고 거기 있는 id 를 보여 준다
export type SideJump = { kind: SideKind; id: string }

const MEMOS = 2       // 펼치기 전에 보여 줄 개수
const NOTES = 3
const NOTICE_MS = 5000

interface Props {
  todos: ReturnType<typeof useTodos>
  wiki: ReturnType<typeof useWiki>
  openNoteId: string | null       // 본문에 열어 둔 노트
  onOpenNote: (id: string) => void
  onMoveToToday: (ids: string[]) => void  // 지난 할 일을 오늘로
  day: string                     // 고른 날 — 오늘이면 일정과 할 일을 한 묶음으로
  agenda: ReactNode               // 그날의 일정 목록
  onRule: (id: string, rule: TodoRepeat) => void  // 반복 할 일의 주기 바꾸기
  goals: Goal[]                   // 할 일을 이을 로드맵 목표
  onGoal: (id: string, link: GoalLink) => void
  onAllRepeats: () => void  // 설정의 반복 관리 열기
  onDeleted: (deleted: Deleted | null) => void  // 지운 것을 되돌릴 수 있게 알린다
  jump: SideJump | null
  onSearch: () => void
  roadmapOpen: boolean
  onRoadmap: () => void   // 본문 자리에 로드맵 열고 닫기
  settingsOpen: boolean
  onSettings: () => void  // 본문 자리에 설정 열고 닫기
}

// 왼쪽 사이드바 아래쪽 — 오늘 할 일, 메모, 노트를 한 줄로 잇는다. 할 일만 스크롤되고 메모와 노트는 그 아래에 늘 보인다.
// 메모나 노트의 제목을 누르면 그 묶음만 펼친다. 일기는 2일 보기 시간표 옆에, 설정은 본문 자리에 열린다.
export function Sidebar({ todos, wiki, openNoteId, onOpenNote, onMoveToToday, day, agenda, onRule, onAllRepeats, goals, onGoal, onDeleted, jump, onSearch, roadmapOpen, onRoadmap, settingsOpen, onSettings }: Props) {
  const { notes, addNote, updateNote, removeNote, togglePin } = useNotes()
  const folders = useExpanded()
  const [open, setOpen] = useState<'memo' | 'note' | null>(null)  // 펼친 묶음
  const [kind, setKind] = useState<SideKind>('todo')              // 적을 종류 — 펼친 묶음을 따라간다
  const [foundMemo, setFoundMemo] = useState<string>()            // 검색으로 온 메모 — 묶음을 직접 여닫으면 잊는다
  const show = (next: 'memo' | 'note' | null) => {
    setOpen(next)
    setKind(next ?? 'todo')
    setFoundMemo(undefined)
  }
  useEffect(() => {
    if (!jump) return
    show(jump.kind === 'todo' ? null : jump.kind)
    if (jump.kind === 'memo') setFoundMemo(jump.id)
  }, [jump])

  // 여닫을 때 누른 제목이 사라지므로 포커스를 옮겨 준다
  const panelRef = useRef<HTMLDivElement>(null)
  const focusNext = useRef<string | null>(null)
  useEffect(() => {
    if (focusNext.current) panelRef.current?.querySelector<HTMLElement>(focusNext.current)?.focus()
    focusNext.current = null
  }, [open])
  const expand = (next: 'memo' | 'note') => { focusNext.current = '.side-back'; show(next) }
  const fold = () => { focusNext.current = `[data-side="${open}"]`; show(null) }

  // 날을 고르면 맨 위의 그날 일정이 보이게
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }) }, [day])

  // 오늘 목록에 안 나오는 반복을 만들었을 때 언제부터 나오는지 잠깐 알린다
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(id)
  }, [notice])
  const tellStart = (name: string, r: TodoRepeat) => {
    const day = isRepeatDay(r, todayStr()) ? undefined : nextRepeatDay(r, todayStr())
    setNotice(day ? L.todo.startsLater(name, formatShortDate(day)) : '')
  }

  const handleAddMemo = (content: string) => {
    const now = new Date().toISOString()
    const note: Note = {
      id: crypto.randomUUID(),
      content,
      createdAt: now,
      updatedAt: now,
      pinned: false,
      archived: false,
    }
    addNote(note)
  }

  // 만든 것이 보이는 자리로 — 다른 묶음이 펼쳐져 있으면 접는다
  const showAdded = (added: SideKind) => { if (open && open !== added) setOpen(null) }

  const memos = (limit?: number) => (
    <MemoView
      notes={notes}
      limit={limit}
      foundId={foundMemo}
      onUpdate={updateNote}
      onRemove={id => onDeleted(removeNote(id))}
      onTogglePin={togglePin}
    />
  )
  const docs = (limit?: number) => <WikiView wiki={wiki} folders={folders} limit={limit} onDeleted={onDeleted} openId={openNoteId} onOpen={onOpenNote} />
  const head = (id: 'memo' | 'note', label: string, count: number) => (
    <button className="side-head" data-side={id} onClick={() => expand(id)} aria-expanded={false}>
      {label}{count > 0 && <span>{count}</span>}
    </button>
  )

  return (
    <div className="cal-side-panel" ref={panelRef}>
      {open ? (
        <div
          className="side-scroll side-open"
          onKeyDown={e => {
            if (e.key !== 'Escape' || (e.target as HTMLElement).matches('input, textarea')) return
            e.stopPropagation()
            fold()
          }}
        >
          <button className="side-back" onClick={fold} aria-expanded title={L.side.back(open === 'memo' ? L.common.memo : L.common.notes)}>
            <Icon name="left" />{open === 'memo' ? L.common.memo : L.common.notes}
          </button>
          {open === 'memo' ? memos() : docs()}
        </div>
      ) : <>
        <div className="side-scroll" ref={scrollRef}>
          {agenda}
          {day !== todayStr() && <div className="side-head">{L.todo.todayTodos}</div>}
          <TodoList
            todayTodos={todos.todayTodos}
            overdueTodos={todos.overdueTodos}
            onMoveToToday={onMoveToToday}
            onToggle={todos.toggleTodo}
            onRemove={id => onDeleted(todos.removeTodo(id))}
            onAdd={todos.addTodo}
            getChildren={todos.getChildren}
            onMoveTodo={todos.moveTodo}
            onUpdate={todos.updateTodo}
            onRule={(todo, rule) => { onRule(todo.id, rule); tellStart(todo.text, rule) }}
            goals={goals}
            onGoal={onGoal}
            onAllRepeats={onAllRepeats}
          />
        </div>
        <div className="side-pinned">
          {head('memo', L.common.memo, notes.filter(n => !n.archived).length)}
          {memos(MEMOS)}
          {head('note', L.common.notes, wiki.nodes.filter(n => n.type === 'doc').length)}
          {docs(NOTES)}
        </div>
      </>}

      {notice && <div className="todo-notice" role="status">{notice}</div>}
      <SideAdd
        kind={kind}
        onKind={setKind}
        goals={goals}
        onTodo={(text, options) => {
          todos.addTodo(text, options)
          if (options.repeat) tellStart(text, options.repeat)
          showAdded('todo')
        }}
        onMemo={text => { handleAddMemo(text); showAdded('memo') }}
        onDoc={title => { onOpenNote(wiki.createDoc(null, title).id); showAdded('note') }}
        onFolder={title => { folders.toggle(wiki.createFolder(null, title).id, true); setOpen('note') }}
      />
      <div className="side-nav">
        <button
          className={`cal-roadmap-btn${roadmapOpen ? ' active' : ''}`}
          onClick={onRoadmap}
          aria-pressed={roadmapOpen}
          aria-label={L.roadmap.title}
          title={L.roadmap.title}
        ><Icon name="flag" /></button>
        <button className="cal-search-btn" onClick={onSearch} aria-label={L.search.open} title={L.search.open}><Icon name="search" /></button>
        <button
          className={`cal-settings-btn${settingsOpen ? ' active' : ''}`}
          onClick={onSettings}
          aria-pressed={settingsOpen}
          aria-label={L.tabs.settings}
          title={L.tabs.settings}
        ><Icon name="settings" /></button>
      </div>
    </div>
  )
}
