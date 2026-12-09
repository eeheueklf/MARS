import { useEffect, useState } from 'react'
import { ActivityProposal } from '../types/activity'
import { formatShortDate, parseTime } from '../utils/date'
import { timeRange } from './model'

interface Props {
  proposal: ActivityProposal
  onAccept: (name: string) => void
  onDismiss: () => void
  onClose: () => void
}

// Claude Code로 한 일 제안의 상세 — 이름을 고쳐 확정하면 완료된 시간 블록이 되고, 무시하면 다시 뜨지 않는다
export function ProposalPanel({ proposal: p, onAccept, onDismiss, onClose }: Props) {
  const [name, setName] = useState(p.name)
  useEffect(() => setName(p.name), [p.id, p.name])

  const accept = () => onAccept(name.trim() || p.name)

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

      <div className="cal-proposal-actions">
        <button className="cal-proposal-accept" onClick={accept}>확정</button>
        <button className="cal-proposal-dismiss" onClick={onDismiss}>무시</button>
      </div>
      <div className="cal-proposal-note">확정하면 완료한 할 일로 시간표에 남고, 무시하면 다시 뜨지 않아요.</div>
    </aside>
  )
}
