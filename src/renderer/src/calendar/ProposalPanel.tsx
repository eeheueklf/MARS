import { useEffect, useState } from 'react'
import { L } from '../i18n'
import type { ActivityProposal } from '../../../shared/claude'
import { Todo } from '../types/todo'
import { groupParts } from '../types/activity'
import { formatShortDate, parseTime } from '../utils/date'
import { timeRange } from './model'

interface Props {
  proposal: ActivityProposal
  index: number  // 시간순으로 몇 번째 제안인지 (0부터)
  count: number  // 아직 확정·무시하지 않은 제안 수
  onStep: (dir: 1 | -1) => void  // 이전·다음 제안으로
  match?: Todo  // 같은 일로 보이는 아직 안 끝낸 할 일 — 있으면 확정이 이 할 일을 완료로 바꾼다
  onAccept: (name: string, into?: Todo) => void  // into 가 없으면 새 블록으로
  onDismiss: () => void
  onClose: () => void
}

// 코딩 작업 제안의 상세 — 이름을 고쳐 확정하면 완료된 시간 블록이 되고, 무시하면 다시 뜨지 않는다.
// 같은 일로 보이는 할 일이 있으면 확정이 그 할 일을 완료로 바꾸고, 새 블록으로 남기는 건 따로 고른다
export function ProposalPanel({ proposal: p, index, count, onStep, match, onAccept, onDismiss, onClose }: Props) {
  const [name, setName] = useState(p.name)
  useEffect(() => setName(p.name), [p.id, p.name])

  const asNew = () => onAccept(name.replace(/\s+/g, ' ').trim() || p.name)
  const accept = () => match ? onAccept(match.text, match) : asNew()

  return (
    <aside className="cal-panel" onPointerDown={e => e.stopPropagation()}>
      <div className="cal-panel-head">
        <button className="cal-icon-btn" onClick={onClose} title={L.common.close}>×</button>
        {/* 다른 날·화면 밖에 있어 안 보이는 제안으로 건너간다 */}
        {count > 1 && (
          <div className="cal-proposal-step">
            <button className="cal-icon-btn" onClick={() => onStep(-1)} disabled={index <= 0} title={L.proposal.prev}>‹</button>
            <span>{index + 1} / {count}</span>
            <button className="cal-icon-btn" onClick={() => onStep(1)} disabled={index >= count - 1} title={L.proposal.next}>›</button>
          </div>
        )}
      </div>

      <div className="cal-proposal-kicker">{L.proposal.kicker}</div>
      {/* 여러 이름을 이어 붙인 제목은 길다 — 줄을 바꿔 가며 다 보이게 */}
      <textarea
        className="cal-panel-title cal-proposal-title"
        rows={1}
        value={name}
        placeholder={p.name}
        autoFocus
        onChange={e => setName(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); accept() } }}
      />

      <div className="cal-panel-row">
        <span className="cal-panel-label">{L.common.date}</span>
        <span className="cal-proposal-value">{formatShortDate(p.date)}</span>
      </div>
      <div className="cal-panel-row">
        <span className="cal-panel-label">{L.common.time}</span>
        <span className="cal-proposal-value">{timeRange(parseTime(p.start), parseTime(p.end))}</span>
      </div>
      {/* 이 시간에 한 일들 — 프로젝트별로 묶어, 프로젝트 이름을 위에 작게. 이름이 프로젝트 이름뿐이면 (봇과 나눈 대화 등) 한 줄만 */}
      <div className="cal-panel-row cal-proposal-parts-row">
        <span className="cal-panel-label">{L.proposal.work}</span>
        <ul className="cal-proposal-parts">
          {groupParts(p.parts).map(g => (
            <li key={g.project}>
              {!(g.names.length === 1 && g.names[0] === g.project) && <span className="cal-proposal-project">{g.project}</span>}
              {g.names.map(name => <span key={name} className="cal-proposal-value">{name}</span>)}
            </li>
          ))}
        </ul>
      </div>

      {match && (
        <div className="cal-panel-row">
          <span className="cal-panel-label">{L.common.todo}</span>
          <span className="cal-proposal-value">{match.text}</span>
        </div>
      )}

      <div className="cal-proposal-actions">
        <button className="cal-proposal-accept" onClick={accept}>{match ? L.proposal.completeTodo : L.proposal.confirm}</button>
        {match && <button className="cal-proposal-dismiss" onClick={asNew}>{L.proposal.asNewBlock}</button>}
        <button className="cal-proposal-dismiss" onClick={onDismiss}>{L.proposal.dismiss}</button>
      </div>
      <div className="cal-proposal-note">
        {match
          ? L.proposal.matchNote(match.text)
          : L.proposal.note}
      </div>
    </aside>
  )
}
