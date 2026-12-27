import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { WikiNode } from '../types/wiki'
import { VIEW_ONLY } from '../hooks/useRecords'

interface Props {
  node: WikiNode
  folder?: string  // 들어 있는 폴더 이름
  wide: boolean    // 본문 자리를 다 쓰나 — 아니면 달력 오른쪽 아래에 띄운다
  onWide: (wide: boolean) => void
  onSave: (content: string) => void
  onClose: () => void
}

// 노트 — 달력 위에 작게 띄우거나 본문 자리에 넓게 연다. ×, Esc 로 닫는다.
// 두 모양의 뼈대가 같아야 한다 — 다르면 모양을 바꿀 때 글 칸이 새로 만들어져 커서와 되돌리기가 사라진다
export function NotePage({ node, folder, wide, onWide, onSave, onClose }: Props) {
  const [content, setContent] = useState(node.content ?? '')
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | ''>('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<string | null>(null)   // 저장 대기 중인 내용
  // onSave는 매 렌더 새로 만들어지므로 ref로 최신 참조 유지 (언마운트 flush용)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave

  // 언마운트(닫기·다른 노트 열기) 시 대기 중인 내용을 유실 없이 저장
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      if (pending.current !== null) onSaveRef.current(pending.current)
    }
  }, [])

  const handleChange = (val: string) => {
    setContent(val)
    pending.current = val
    setSaveStatus('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      onSaveRef.current(val)
      pending.current = null
      setSaveStatus('saved')
    }, 800)
  }

  return (
    <section className={wide ? 'note-wide' : 'note-float'} aria-label={node.title}>
      <header className={wide ? 'cal-top' : 'note-bar'}>
        {wide && <h1 className="cal-title">{node.title}</h1>}
        {folder && <span className="note-folder">{folder}</span>}
        <div className="cal-nav">
          {saveStatus && <span className="wiki-save-status">{saveStatus === 'saved' ? L.common.saved : '…'}</span>}
          <button className="cal-icon-btn" onClick={() => onWide(!wide)} title={wide ? L.wiki.shrink : L.wiki.widen} aria-label={wide ? L.wiki.shrink : L.wiki.widen}><Icon name={wide ? 'shrink' : 'widen'} /></button>
          <button className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
        </div>
      </header>
      <div className={wide ? 'cal-sheet' : 'note-body'}>
        {!wide && <h1 className="note-title">{node.title}</h1>}
        <textarea
          autoFocus
          className="note-textarea"
          aria-label={node.title}
          // 보기 전용이면 읽기만 — 폴더의 파일이 바뀌면 바로 따라가게 받은 내용을 그대로 보여 준다
          value={VIEW_ONLY ? node.content ?? '' : content}
          readOnly={VIEW_ONLY}
          onChange={e => handleChange(e.target.value)}
          onKeyDown={e => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) onClose() }}
          placeholder={VIEW_ONLY ? undefined : L.wiki.docPlaceholder}
        />
      </div>
    </section>
  )
}
