import { useState } from 'react'
import { Note } from '../types/note'
import { Journal } from '../types/journal'
import { useTodos } from '../hooks/useTodos'
import { useNotes } from '../hooks/useNotes'
import { TodoList } from '../components/TodoList'
import { MemoView } from '../components/MemoView'
import { WikiView } from '../components/WikiView'
import { JournalView } from '../components/JournalView'
import { SettingsView } from '../components/SettingsView'

type SideTab = 'todo' | 'memo' | 'note' | 'journal' | 'settings'

interface Props {
  todos: ReturnType<typeof useTodos>
  journals: Journal[]
  onSaveJournal: (journal: Journal) => void
  date: string                        // 캘린더 기준일 — 일기 탭이 이 날을 보여 준다
  onOpenDate: (date: string) => void  // 캘린더 기준일 바꾸기
  hideJournal: boolean                // 일 보기는 일기를 시간표 옆에 두므로 탭을 감춘다 (같은 글을 두 곳에서 고치지 않게)
}

// 왼쪽 사이드바 아래쪽 — 예전 위젯의 탭들 (할 일 / 메모 / 일기 / 설정)
export function Sidebar({ todos, journals, onSaveJournal, date, onOpenDate, hideJournal }: Props) {
  const { notes, addNote, removeNote, togglePin } = useNotes()
  const [picked, setTab] = useState<SideTab>('todo')
  const tab = hideJournal && picked === 'journal' ? 'todo' : picked

  const handleAddMemo = (content: string) => {
    const now = new Date().toISOString()
    const note: Note = {
      id: crypto.randomUUID(),
      title: '',
      content,
      createdAt: now,
      updatedAt: now,
      pinned: false,
      tags: [],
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
        {tabButton('todo', '할 일')}
        {tabButton('memo', '메모')}
        {tabButton('note', '노트')}
        {!hideJournal && tabButton('journal', '일기')}
        {tabButton('settings', '⚙', '설정')}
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
        {tab === 'journal' && (
          <JournalView
            date={date}
            journals={journals}
            allTodos={todos.allTodos}
            onSave={onSaveJournal}
            onDateChange={onOpenDate}
          />
        )}
        {tab === 'settings' && <SettingsView />}
      </div>
    </div>
  )
}
