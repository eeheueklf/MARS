import { useEffect, useRef, useState } from 'react'
import { Journal } from '../types/journal'
import { Todo } from '../types/todo'
import { todayStr, formatShortDate } from '../utils/date'

interface Props {
  journals: Journal[]
  allTodos: Todo[]
  onSave: (journal: Journal) => void
}

export function JournalView({ journals, allTodos, onSave }: Props) {
  const viewDate = todayStr()
  const [content, setContent] = useState('')
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | ''>('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const journalIdRef = useRef<string>(crypto.randomUUID())

  const journal = journals.find(j => j.date === viewDate) ?? null

  useEffect(() => {
    setContent(journal?.content ?? '')
    if (journal) journalIdRef.current = journal.id
    else journalIdRef.current = crypto.randomUUID()
    setSaveStatus('')
  }, [viewDate, journals.length])

  const triggerSave = (newContent: string) => {
    setSaveStatus('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      const now = new Date().toISOString()
      onSave({
        id: journalIdRef.current,
        date: viewDate,
        content: newContent,
        createdAt: journal?.createdAt ?? now,
        updatedAt: now,
      })
      setSaveStatus('saved')
    }, 600)
  }

  const handleContentChange = (val: string) => {
    setContent(val)
    triggerSave(val)
  }

  const completedTodos = allTodos.filter(t => t.date === viewDate && t.done)
  const isToday = viewDate === todayStr()

  return (
    <div className="journal-view">
      <div className="journal-nav">
        <span className="journal-date">{formatShortDate(viewDate)}{isToday && ' · 오늘'}</span>
        {saveStatus && (
          <span className="journal-save-status">{saveStatus === 'saved' ? '저장됨' : '…'}</span>
        )}
      </div>

      {completedTodos.length > 0 && (
        <div className="journal-completed">
          <div className="journal-completed-header">오늘 완료한 일</div>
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
