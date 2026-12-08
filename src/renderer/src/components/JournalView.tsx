import { useEffect, useRef, useState } from 'react'
import { Journal } from '../types/journal'
import { Todo } from '../types/todo'
import { todayStr, formatShortDate } from '../utils/date'

interface Props {
  date: string                       // 보여 줄 날 — 캘린더에서 고른 날을 따라간다
  journals: Journal[]
  allTodos: Todo[]
  onSave: (journal: Journal) => void
  onDateChange?: (date: string) => void
  pane?: boolean                     // 일 보기 옆에 놓일 때 — 날짜는 시간표 쪽에 이미 있으니 빼고 제목만
}

export function JournalView({ date, journals, allTodos, onSave, onDateChange, pane }: Props) {
  const [content, setContent] = useState('')
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | ''>('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingSave = useRef<(() => void) | null>(null)
  const journalIdRef = useRef<string>(crypto.randomUUID())

  const journal = journals.find(j => j.date === date) ?? null

  // 날짜를 바꾸기 전에 쓰던 글은 그 날짜로 바로 저장한다
  const flush = () => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = null
    pendingSave.current?.()
    pendingSave.current = null
  }

  useEffect(() => {
    setContent(journal?.content ?? '')
    journalIdRef.current = journal?.id ?? crypto.randomUUID()
    setSaveStatus('')
    return flush
  }, [date, journals.length])

  const triggerSave = (newContent: string) => {
    setSaveStatus('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    // 저장할 날짜·id 는 지금 값으로 묶어 둔다 (그 사이 날짜를 넘겨도 다른 날에 저장되지 않게)
    const id = journalIdRef.current
    const createdAt = journal?.createdAt
    const saveDate = date
    pendingSave.current = () => {
      const now = new Date().toISOString()
      onSave({ id, date: saveDate, content: newContent, createdAt: createdAt ?? now, updatedAt: now })
    }
    saveTimer.current = setTimeout(() => {
      pendingSave.current?.()
      pendingSave.current = null
      setSaveStatus('saved')
    }, 600)
  }

  const handleContentChange = (val: string) => {
    setContent(val)
    triggerSave(val)
  }

  const completedTodos = allTodos.filter(t => t.date === date && t.done)
  const isToday = date === todayStr()

  return (
    <div className="journal-view">
      <div className="journal-nav">
        {pane
          ? <span className="journal-pane-title">일기</span>
          : <span className="journal-date">{formatShortDate(date)}{isToday && ' · 오늘'}</span>}
        {!pane && !isToday && (
          <button className="journal-today-btn" onClick={() => onDateChange?.(todayStr())}>오늘</button>
        )}
        {saveStatus && (
          <span className="journal-save-status">{saveStatus === 'saved' ? '저장됨' : '…'}</span>
        )}
      </div>

      {completedTodos.length > 0 && (
        <div className="journal-completed">
          <div className="journal-completed-header">{isToday ? '오늘 완료한 일' : '이 날 완료한 일'}</div>
          <ul className="journal-completed-list">
            {completedTodos.map(t => (
              <li key={t.id} className="journal-completed-item">
                <span className="journal-check">✓</span>
                <span>{t.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <textarea
        className="journal-textarea"
        value={content}
        onChange={e => handleContentChange(e.target.value)}
        placeholder={isToday ? '오늘 하루는 어땠나요?' : '이 날의 기록...'}
      />
    </div>
  )
}
