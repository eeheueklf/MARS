import { useState, useEffect, useRef } from 'react'
import { Journal } from '../types/journal'
import { Todo } from '../types/todo'
import { todayStr, formatShortDate } from '../utils/date'

const MOODS = [
  { key: 'great', label: '😄' },
  { key: 'good',  label: '🙂' },
  { key: 'okay',  label: '😐' },
  { key: 'bad',   label: '😕' },
] as const

interface Props {
  journals: Journal[]
  allTodos: Todo[]
  onSave: (journal: Journal) => void
}

export function JournalView({ journals, allTodos, onSave }: Props) {
  const [viewDate, setViewDate] = useState(todayStr())
  const [content, setContent] = useState('')
  const [mood, setMood] = useState<Journal['mood']>(undefined)
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | ''>('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const journalIdRef = useRef<string>(crypto.randomUUID())

  const journal = journals.find(j => j.date === viewDate) ?? null

  useEffect(() => {
    setContent(journal?.content ?? '')
    setMood(journal?.mood)
    if (journal) journalIdRef.current = journal.id
    else journalIdRef.current = crypto.randomUUID()
    setSaveStatus('')
  }, [viewDate, journals.length])

  const triggerSave = (newContent: string, newMood: Journal['mood']) => {
    setSaveStatus('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      const now = new Date().toISOString()
      onSave({
        id: journalIdRef.current,
        date: viewDate,
        content: newContent,
        mood: newMood,
        createdAt: journal?.createdAt ?? now,
        updatedAt: now,
      })
      setSaveStatus('saved')
    }, 600)
  }

  const handleContentChange = (val: string) => {
    setContent(val)
    triggerSave(val, mood)
  }

  const handleMoodChange = (m: Journal['mood']) => {
    const next = mood === m ? undefined : m
    setMood(next)
    triggerSave(content, next)
  }

  const prevDay = () => {
    const d = new Date(viewDate + 'T00:00:00')
    d.setDate(d.getDate() - 1)
    setViewDate(d.toISOString().slice(0, 10))
  }

  const nextDay = () => {
    const d = new Date(viewDate + 'T00:00:00')
    d.setDate(d.getDate() + 1)
    const next = d.toISOString().slice(0, 10)
    if (next <= todayStr()) setViewDate(next)
  }

  const completedTodos = allTodos.filter(t => t.date === viewDate && t.done)
  const isToday = viewDate === todayStr()

  return (
    <div className="journal-view">
      <div className="journal-nav">
        <button className="journal-nav-btn" onClick={prevDay}>‹</button>
        <span className="journal-date">{formatShortDate(viewDate)}{isToday && ' · 오늘'}</span>
        <button className="journal-nav-btn" onClick={nextDay} disabled={isToday}>›</button>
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

      <div className="journal-mood">
        <span className="journal-mood-label">기분</span>
        <div className="journal-mood-btns">
          {MOODS.map(m => (
            <button
              key={m.key}
              className={`journal-mood-btn${mood === m.key ? ' active' : ''}`}
              onClick={() => handleMoodChange(m.key)}
              title={m.key}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
