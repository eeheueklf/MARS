import { useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { Note } from '../types/note'
import { useTodos } from '../hooks/useTodos'
import { useNotes } from '../hooks/useNotes'
import type { Deleted } from '../hooks/useUndo'
import { TodoList } from '../components/TodoList'
import { MemoView } from '../components/MemoView'
import { WikiView } from '../components/WikiView'

type SideTab = 'todo' | 'memo' | 'note'

interface Props {
  todos: ReturnType<typeof useTodos>
  onOpenDate: (date: string) => void  // 캘린더 기준일 바꾸기
  onDeleted: (deleted: Deleted | null) => void  // 지운 것을 되돌릴 수 있게 알린다
  settingsOpen: boolean
  onSettings: () => void  // 본문 자리에 설정 열고 닫기
}

// 왼쪽 사이드바 아래쪽 — 예전 위젯의 탭들 (할 일 / 메모 / 노트). 일기는 2일 보기 시간표 옆에, 설정은 본문 자리에 열린다.
export function Sidebar({ todos, onOpenDate, onDeleted, settingsOpen, onSettings }: Props) {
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


  const tabButton = (id: SideTab, label: string) => (
    <button className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>
  )

  return (
    <div className="cal-side-panel">
      <div className="cal-side-tabs">
        {tabButton('todo', L.common.todo)}
        {tabButton('memo', L.common.memo)}
        {tabButton('note', L.common.notes)}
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
            onToggle={todos.toggleTodo}
            onRemove={id => onDeleted(todos.removeTodo(id))}
            onAdd={todos.addTodo}
            getChildren={todos.getChildren}
            onMoveTodo={todos.moveTodo}
            onUpdate={todos.updateTodo}
            onOpenDate={onOpenDate}
          />
        )}
        {tab === 'memo' && (
          <MemoView
            notes={notes}
            onAdd={handleAddMemo}
            onRemove={id => onDeleted(removeNote(id))}
            onTogglePin={togglePin}
          />
        )}
        {tab === 'note' && <WikiView />}
      </div>
    </div>
  )
}
