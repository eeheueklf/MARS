import { useState, useEffect } from 'react'
import './App.css'
import icon from './assets/icon.ico'
import { Tab } from './types/todo'
import { Note } from './types/note'
import { useTodos } from './hooks/useTodos'
import { useWindowMode } from './hooks/useWindowMode'
import { useNotes } from './hooks/useNotes'
import { useJournal } from './hooks/useJournal'
import { usePlanner } from './hooks/usePlanner'
import { MemoView } from './components/MemoView'
import { TodoList } from './components/TodoList'
import { JournalView } from './components/JournalView'
import { HistoryView } from './components/HistoryView'
import { SettingsView } from './components/SettingsView'
import { PlannerView } from './components/PlannerView'
import { WikiView } from './components/WikiView'

export default function App() {
  const {
    allTodos, todayTodos, todayEvents, upcomingEvents,
    overdueTodos, scheduledTodos,
    weekTodos, pastWeekTodos, upcomingWeekTodos,
    addTodo, toggleTodo, removeTodo, moveToToday, moveToDate, moveToWeek,
    getChildren, moveTodo, updateTodo, skipTodo,
  } = useTodos()
  const { mode, switchMode } = useWindowMode()
  const { notes, addNote, removeNote, togglePin, archiveNote } = useNotes()
  const { journals, saveJournal } = useJournal()
  const { data: plannerData } = usePlanner()
  const [tab, setTab] = useState<Tab>('history')
  const [memoTab, setMemoTab] = useState<'memo' | 'note'>('memo')
  const [updateState, setUpdateState] = useState<'idle' | 'available' | 'downloaded'>('idle')

  useEffect(() => {
    window.api.onUpdateAvailable(() => setUpdateState('available'))
    window.api.onUpdateDownloaded(() => setUpdateState('downloaded'))
  }, [])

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
        <button className="close-btn" onClick={() => window.api.closeWindow()} title="닫기">×</button>
      </div>

      {updateState !== 'idle' && (
        <div className="update-banner">
          {updateState === 'available' && <span>업데이트 다운로드 중...</span>}
          {updateState === 'downloaded' && (
            <>
              <span>업데이트 준비 완료</span>
              <button onClick={() => window.api.installUpdate()}>지금 설치</button>
            </>
          )}
        </div>
      )}

      <div className="widget-content">
        {tab === 'history' && (
          <HistoryView
            notes={notes}
            allTodos={allTodos}
            journals={journals}
            plannerData={plannerData}
          />
        )}
        {tab === 'memo' && (
          <div className="subtab-view">
            <div className="subtabs">
              <button className={`subtab ${memoTab === 'memo' ? 'active' : ''}`} onClick={() => setMemoTab('memo')}>메모</button>
              <button className={`subtab ${memoTab === 'note' ? 'active' : ''}`} onClick={() => setMemoTab('note')}>노트</button>
            </div>
            {memoTab === 'memo' ? (
              <MemoView
                notes={notes}
                onAdd={handleAddMemo}
                onRemove={removeNote}
                onTogglePin={togglePin}
                onToTodo={handleMemoToTodo}
              />
            ) : (
              <WikiView />
            )}
          </div>
        )}
        {tab === 'todo' && (
          <TodoList
            todayTodos={todayTodos}
            todayEvents={todayEvents}
            upcomingEvents={upcomingEvents}
            overdueTodos={overdueTodos}
            scheduledTodos={scheduledTodos}
            weekTodos={weekTodos}
            pastWeekTodos={pastWeekTodos}
            upcomingWeekTodos={upcomingWeekTodos}
            onToggle={toggleTodo}
            onRemove={removeTodo}
            onAdd={addTodo}
            onMoveToToday={moveToToday}
            onMoveToDate={moveToDate}
            onMoveToWeek={moveToWeek}
            getChildren={getChildren}
            onMoveTodo={moveTodo}
            onUpdate={updateTodo}
            onSkip={skipTodo}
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
        <button className={`tab ${tab === 'journal' ? 'active' : ''}`} onClick={() => setTab('journal')}>일기</button>
        <button className={`tab ${tab === 'settings' ? 'active' : ''}`} onClick={() => setTab('settings')} title="설정">⚙</button>
      </div>
    </div>
  )
}
