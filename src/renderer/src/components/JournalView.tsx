import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Journal } from '../types/journal'
import { Todo } from '../types/todo'
import { todayStr } from '../utils/date'
import { VIEW_ONLY } from '../hooks/useRecords'

interface Props {
  date: string                       // 보여 줄 날 — 일 보기의 기준일을 따라간다 (날짜 표시는 시간표 쪽에 있다)
  journals: Journal[]
  allTodos: Todo[]
  onSave: (journal: Journal) => void
}

export function JournalView({ date, journals, allTodos, onSave }: Props) {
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
  // 보기 전용이면 다른 PC 에서 고친 내용도 따라간다 (평소에 내용까지 보면 내 저장이 입력 중인 글을 되돌린다)
  }, [date, journals.length, VIEW_ONLY ? journal?.content : null])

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
        <span className="journal-pane-title">{L.journal.title}</span>
        {saveStatus && (
          <span className="journal-save-status">{saveStatus === 'saved' ? L.common.saved : '…'}</span>
        )}
      </div>

      {completedTodos.length > 0 && (
        <div className="journal-completed">
          <div className="journal-completed-header">{isToday ? L.journal.doneToday : L.journal.doneThatDay}</div>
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
        readOnly={VIEW_ONLY}
        placeholder={VIEW_ONLY ? undefined : isToday ? L.journal.placeholderToday : L.journal.placeholder}
      />
    </div>
  )
}
