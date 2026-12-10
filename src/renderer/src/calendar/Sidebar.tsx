import { useState } from 'react'
import { L } from '../i18n'
import { Note } from '../types/note'
import { useTodos } from '../hooks/useTodos'
import { useNotes } from '../hooks/useNotes'
import { TodoList } from '../components/TodoList'
import { MemoView } from '../components/MemoView'
import { WikiView } from '../components/WikiView'
import { PlannerView } from '../components/PlannerView'
import { SettingsView } from '../components/SettingsView'

type SideTab = 'todo' | 'memo' | 'note' | 'planner' | 'settings'

interface Props {
  todos: ReturnType<typeof useTodos>
  date: string                        // 캘린더 기준일 — 플래너가 이 날을 보여 준다
  onOpenDate: (date: string) => void  // 캘린더 기준일 바꾸기
}

// 왼쪽 사이드바 아래쪽 — 예전 위젯의 탭들 (할 일 / 메모 / 노트 / 플래너 / 설정). 일기는 일 보기 시간표 옆에 있다.
export function Sidebar({ todos, date, onOpenDate }: Props) {
  const { notes, addNote, removeNote, togglePin } = useNotes()
  const [tab, setTab] = useState<SideTab>('todo')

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


  const tabButton = (id: SideTab, label: string, title?: string) => (
    <button className={tab === id ? 'active' : ''} onClick={() => setTab(id)} title={title}>{label}</button>
  )

  return (
    <div className="cal-side-panel">
      <div className="cal-side-tabs">
        {tabButton('todo', L.common.todo)}
        {tabButton('memo', L.common.memo)}
        {tabButton('note', L.common.notes)}
        {tabButton('planner', L.tabs.planner)}
        {tabButton('settings', '⚙', L.tabs.settings)}
      </div>

      <div className="cal-side-content">
        {tab === 'todo' && (
          <TodoList
            todayTodos={todos.todayTodos}
            upcomingEvents={todos.upcomingEvents}
            overdueTodos={todos.overdueTodos}
            scheduledTodos={todos.scheduledTodos}
            onToggle={todos.toggleTodo}
            onRemove={todos.removeTodo}
            onAdd={todos.addTodo}
            onMoveToToday={todos.moveToToday}
            getChildren={todos.getChildren}
            onMoveTodo={todos.moveTodo}
            onUpdate={todos.updateTodo}
            onSkip={todos.skipTodo}
            onOpenDate={onOpenDate}
          />
        )}
        {tab === 'memo' && (
          <MemoView
            notes={notes}
            onAdd={handleAddMemo}
            onRemove={removeNote}
            onTogglePin={togglePin}
          />
        )}
        {tab === 'note' && <WikiView />}
        {tab === 'planner' && <PlannerView date={date} onDate={onOpenDate} onExport={todos.addBlocks} />}
        {tab === 'settings' && <SettingsView />}
      </div>
    </div>
  )
}
