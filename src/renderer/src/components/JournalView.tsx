import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Journal } from '../types/journal'
import { todayStr } from '../utils/date'
import { editorBuffer } from '../utils/editorSave'
import { VIEW_ONLY } from '../hooks/useRecords'

interface Props {
  date: string                       // 보여 줄 날 — 2일 보기의 고른 날을 따라간다 (날짜 표시는 시간표 쪽에 있다)
  journals: Journal[]
  onSave: (journal: Journal) => boolean
}

export function JournalView({ date, journals, onSave }: Props) {
  const [content, setContent] = useState('')
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | ''>('')
  const [buffer] = useState(editorBuffer)
  const journalIdRef = useRef<string>(crypto.randomUUID())

  const journal = journals.find(j => j.date === date) ?? null

  useEffect(() => {
    setContent(journal?.content ?? '')
    journalIdRef.current = journal?.id ?? crypto.randomUUID()
    setSaveStatus('')
    return () => { buffer.flush() }
  // 보기 전용이면 다른 PC 에서 고친 내용도 따라간다 (평소에 내용까지 보면 내 저장이 입력 중인 글을 되돌린다)
  }, [date, journals.length, VIEW_ONLY ? journal?.content : null])

  const triggerSave = (newContent: string) => {
    setSaveStatus('saving')
    // 저장할 날짜·id 는 지금 값으로 묶어 둔다 (그 사이 날짜를 넘겨도 다른 날에 저장되지 않게)
    const id = journalIdRef.current
    const createdAt = journal?.createdAt
    const saveDate = date
    buffer.schedule(() => {
      const now = new Date().toISOString()
      return onSave({ id, date: saveDate, content: newContent, createdAt: createdAt ?? now, updatedAt: now })
    }, 600, () => setSaveStatus('saved'))
  }

  const handleContentChange = (val: string) => {
    setContent(val)
    triggerSave(val)
  }

  const isToday = date === todayStr()

  return (
    <div className="journal-view">
      <div className="journal-nav">
        <span className="journal-pane-title">{L.journal.title}</span>
        {saveStatus && (
          <span className="journal-save-status">{saveStatus === 'saved' ? L.common.saved : '…'}</span>
        )}
      </div>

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
