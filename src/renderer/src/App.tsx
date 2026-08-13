import { useState } from 'react'
import './App.css'
import icon from './assets/icon.ico'
import { Tab } from './types/todo'
import { Note } from './types/note'
import { useTodos } from './hooks/useTodos'
import { useWindowMode } from './hooks/useWindowMode'
import { useNotes } from './hooks/useNotes'
import { useJournal } from './hooks/useJournal'
import { usePlanner } from './hooks/usePlanner'
import { usePlannerAlarm } from './hooks/usePlannerAlarm'
import { MemoView } from './components/MemoView'
import { TodoList } from './components/TodoList'
import { JournalView } from './components/JournalView'
import { HistoryView } from './components/HistoryView'
import { SettingsView } from './components/SettingsView'
import { PlannerView } from './components/PlannerView'
import { MusicView } from './components/MusicView'

export default function App() {
  const {
    allTodos, todayTodos, overdueTodos, laterTodos,
    addTodo, toggleTodo, removeTodo, moveToToday,
  } = useTodos()
  const { mode, switchMode } = useWindowMode()
  const { notes, addNote, removeNote, togglePin, archiveNote } = useNotes()
  const { journals, saveJournal } = useJournal()
  const { data: plannerData } = usePlanner()
  usePlannerAlarm()
  const [tab, setTab] = useState<Tab>('history')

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

  const handleMemoToTodo = (note: Note) => {
    addTodo(note.content || note.title)
    archiveNote(note.id)
  }

  const done = todayTodos.filter(t => t.done).length
  const total = todayTodos.length
  const remaining = total - done

  if (mode === 'badge') {
    return (
      <div className="badge-wrapper">
        <div className="badge" onDoubleClick={() => switchMode('full')}>
          <img src={icon} className="badge-icon" />
          <span className="badge-progress">{done} / {total}</span>
          <span className="badge-label">오늘 할 일 {remaining}개</span>
        </div>
      </div>
    )
  }

  return (
    <div className="widget">
      <div className="titlebar">
        <img src={icon} className="titlebar-icon" />
        <span className="titlebar-title">my space</span>
        <button className="collapse-btn" onClick={() => switchMode('badge')}>−</button>
      </div>

      <div className="widget-content">
        <MusicView isActive={tab === 'music'} />
        {tab === 'history' && (
          <HistoryView
            notes={notes}
            allTodos={allTodos}
            journals={journals}
            plannerData={plannerData}
          />
        )}
        {tab === 'memo' && (
          <MemoView
            notes={notes}
            onAdd={handleAddMemo}
            onRemove={removeNote}
            onTogglePin={togglePin}
            onToTodo={handleMemoToTodo}
          />
        )}
        {tab === 'todo' && (
          <TodoList
            todayTodos={todayTodos}
            overdueTodos={overdueTodos}
            laterTodos={laterTodos}
            onToggle={toggleTodo}
            onRemove={removeTodo}
            onAdd={addTodo}
            onMoveToToday={moveToToday}
          />
        )}
        {tab === 'journal' && (
          <JournalView
            journals={journals}
            allTodos={allTodos}
            onSave={saveJournal}
          />
        )}
        {tab === 'settings' && <SettingsView />}
        {tab === 'planner' && <PlannerView />}
      </div>

      <div className="bottom-tabs">
        <button className={`tab ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>홈</button>
        <button className={`tab ${tab === 'memo' ? 'active' : ''}`} onClick={() => setTab('memo')}>메모</button>
        <button className={`tab ${tab === 'todo' ? 'active' : ''}`} onClick={() => setTab('todo')}>할 일</button>
        <button className={`tab ${tab === 'planner' ? 'active' : ''}`} onClick={() => setTab('planner')}>플래너</button>
        <button className={`tab ${tab === 'music' ? 'active' : ''}`} onClick={() => setTab('music')}>음악</button>
        <button className={`tab ${tab === 'journal' ? 'active' : ''}`} onClick={() => setTab('journal')}>일기</button>
        <button className={`tab ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')} title="설정">⚙</button>
      </div>
    </div>
  )
}
