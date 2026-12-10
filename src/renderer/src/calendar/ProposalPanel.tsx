import { useEffect, useState } from 'react'
import { ActivityProposal } from '../types/activity'
import { Todo } from '../types/todo'
import { formatShortDate, parseTime } from '../utils/date'
import { timeRange } from './model'

interface Props {
  proposal: ActivityProposal
  match?: Todo  // 같은 일로 보이는 아직 안 끝낸 할 일 — 있으면 확정이 이 할 일을 완료로 바꾼다
  onAccept: (name: string, into?: Todo) => void  // into 가 없으면 새 블록으로
  onDismiss: () => void
  onClose: () => void
}

// Claude Code로 한 일 제안의 상세 — 이름을 고쳐 확정하면 완료된 시간 블록이 되고, 무시하면 다시 뜨지 않는다.
// 같은 일로 보이는 할 일이 있으면 확정이 그 할 일을 완료로 바꾸고, 새 블록으로 남기는 건 따로 고른다
export function ProposalPanel({ proposal: p, match, onAccept, onDismiss, onClose }: Props) {
  const [name, setName] = useState(p.name)
  useEffect(() => setName(p.name), [p.id, p.name])

  const asNew = () => onAccept(name.trim() || p.name)
  const accept = () => match ? onAccept(match.text, match) : asNew()

  return (
    <aside className="cal-panel" onPointerDown={e => e.stopPropagation()}>
      <div className="cal-panel-head">
        <button className="cal-icon-btn" onClick={onClose} title="닫기 (Esc)">×</button>
      </div>

      <div className="cal-proposal-kicker">Claude Code로 한 일 · 제안</div>
      <input
        className="cal-panel-title"
        value={name}
        placeholder={p.name}
        autoFocus
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') accept() }}
      />

      <div className="cal-panel-row">
        <span className="cal-panel-label">날짜</span>
        <span className="cal-proposal-value">{formatShortDate(p.date)}</span>
      </div>
      <div className="cal-panel-row">
        <span className="cal-panel-label">시간</span>
        <span className="cal-proposal-value">{timeRange(parseTime(p.start), parseTime(p.end))}</span>
      </div>
      <div className="cal-panel-row">
        <span className="cal-panel-label">작업</span>
        <span className="cal-proposal-value">{p.project}</span>
      </div>

      {match && (
        <div className="cal-panel-row">
          <span className="cal-panel-label">할 일</span>
          <span className="cal-proposal-value">{match.text}</span>
        </div>
      )}

      <div className="cal-proposal-actions">
        <button className="cal-proposal-accept" onClick={accept}>{match ? '할 일 완료' : '확정'}</button>
        {match && <button className="cal-proposal-dismiss" onClick={asNew}>새 블록으로</button>}
        <button className="cal-proposal-dismiss" onClick={onDismiss}>무시</button>
      </div>
      <div className="cal-proposal-note">
        {match
          ? `'${match.text}' 할 일과 같은 일로 보여요. '할 일 완료'는 그 할 일을 이 시간에 끝낸 것으로 바꾸고, '새 블록으로'는 위 이름으로 따로 남겨요.`
          : '확정하면 완료한 할 일로 시간표에 남고, 무시하면 다시 뜨지 않아요.'}
      </div>
    </aside>
  )
}
