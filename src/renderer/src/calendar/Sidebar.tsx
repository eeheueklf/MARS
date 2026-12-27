import { useEffect, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { Note } from '../types/note'
import { useTodos } from '../hooks/useTodos'
import { useNotes } from '../hooks/useNotes'
import type { useWiki } from '../hooks/useWiki'
import type { TodoRepeat } from '../types/todo'
import type { Goal } from '../types/goal'
import type { GoalLink } from '../components/GoalPop'
import type { Deleted } from '../hooks/useUndo'
import { TodoList } from '../components/TodoList'
import { MemoView } from '../components/MemoView'
import { WikiView } from '../components/WikiView'

// 검색에서 고른 것 — 그 탭을 열고 거기 있는 id 를 보여 준다
export type SideJump = { tab: SideTab; id: string }
type SideTab = 'todo' | 'memo' | 'note'

interface Props {
  todos: ReturnType<typeof useTodos>
  wiki: ReturnType<typeof useWiki>
  openNoteId: string | null       // 본문에 열어 둔 노트
  onOpenNote: (id: string) => void
  onMoveToToday: (ids: string[]) => void  // 지난 할 일을 오늘로
  onOpenDate: (date: string) => void  // 캘린더 기준일 바꾸기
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

// 왼쪽 사이드바 아래쪽 — 예전 위젯의 탭들 (할 일 / 메모 / 노트). 일기는 2일 보기 시간표 옆에, 설정은 본문 자리에 열린다.
export function Sidebar({ todos, wiki, openNoteId, onOpenNote, onMoveToToday, onOpenDate, onRule, onAllRepeats, goals, onGoal, onDeleted, jump, onSearch, roadmapOpen, onRoadmap, settingsOpen, onSettings }: Props) {
  const { notes, addNote, updateNote, removeNote, togglePin } = useNotes()
  const [memoDraft, setMemoDraft] = useState('')  // 쓰던 메모 — 다른 탭에 다녀와도 남게 여기 둔다
  const [tab, setTab] = useState<SideTab>('todo')
  const [found, setFound] = useState<SideJump | null>(null)  // 검색으로 온 것 — 탭을 직접 누르면 잊는다
  useEffect(() => {
    if (!jump) return
    setTab(jump.tab)
    setFound(jump)
  }, [jump])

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


  const tabButton = (id: SideTab, label: string) => (
    <button className={tab === id ? 'active' : ''} onClick={() => { setTab(id); setFound(null) }}>{label}</button>
  )

  return (
    <div className="cal-side-panel">
      <div className="cal-side-tabs">
        {tabButton('todo', L.common.todo)}
        {tabButton('memo', L.common.memo)}
        {tabButton('note', L.common.notes)}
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

      <div className="cal-side-content">
        {tab === 'todo' && (
          <TodoList
            todayTodos={todos.todayTodos}
            upcomingEvents={todos.upcomingEvents}
            scheduledTodos={todos.scheduledTodos}
            overdueTodos={todos.overdueTodos}
            onMoveToToday={onMoveToToday}
            onToggle={todos.toggleTodo}
            onRemove={id => onDeleted(todos.removeTodo(id))}
            onAdd={todos.addTodo}
            getChildren={todos.getChildren}
            onMoveTodo={todos.moveTodo}
            onUpdate={todos.updateTodo}
            onOpenDate={onOpenDate}
            onRule={onRule}
            goals={goals}
            onGoal={onGoal}
            onAllRepeats={onAllRepeats}
          />
        )}
        {tab === 'memo' && (
          <MemoView
            notes={notes}
            foundId={found?.tab === 'memo' ? found.id : undefined}
            draft={memoDraft}
            onDraft={setMemoDraft}
            onAdd={handleAddMemo}
            onUpdate={updateNote}
            onRemove={id => onDeleted(removeNote(id))}
            onTogglePin={togglePin}
          />
        )}
        {tab === 'note' && <WikiView wiki={wiki} onDeleted={onDeleted} openId={openNoteId} onOpen={onOpenNote} />}
      </div>
    </div>
  )
}
