import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { ActivityProposal } from '../../../shared/claude'
import { groupParts } from '../types/activity'
import { VIEW_ONLY } from '../hooks/useRecords'
import { formatShortDate, parseTime } from '../utils/date'
import { timeRange } from './model'
import { SELECTED_ITEM } from './TimeFields'

interface Props {
  proposal: ActivityProposal
  index: number  // 시간순으로 몇 번째 제안인지 (0부터)
  count: number  // 아직 확정·무시하지 않은 제안 수
  onStep: (dir: 1 | -1) => void  // 이전·다음 제안으로
  onAccept: (name: string) => void
  onDismiss: () => void
  dayCount: number  // 이 제안의 날에 있는 제안 수
  onDismissDay: () => void  // 그 날의 제안 모두 무시
  onClose: () => void
}

// 이 시간에 한 일들 — 프로젝트별로 묶어, 프로젝트 이름을 위에 작게. 이름이 프로젝트 이름뿐이면 (봇과 나눈 대화 등) 한 줄만
function WorkRow({ parts }: { parts: ActivityProposal['parts'] }) {
  return (
    <div className="cal-panel-row cal-proposal-parts-row">
      <span className="cal-panel-label">{L.proposal.work}</span>
      <ul className="cal-proposal-parts">
        {groupParts(parts).map(g => (
          <li key={g.project}>
            {!(g.works.length === 1 && g.works[0].name === g.project) && <span className="cal-proposal-project">{g.project}</span>}
            {g.works.map(({ name, url }) => url
              // 기본 브라우저로 열린다 (main/window.ts)
              ? <a key={url} className="cal-proposal-value cal-proposal-link" href={url} target="_blank" rel="noreferrer" title={L.proposal.openPull}>{name} <span>#{url.split('/').pop()}</span></a>
              : <span key={name} className="cal-proposal-value">{name}</span>)}
          </li>
        ))}
      </ul>
    </div>
  )
}

// 확정한 블록의 제목 — 누르면 그 자리에서 고친다. Enter·바깥 클릭이면 저장, Esc 나 빈 제목이면 원래대로
function WorkTitle({ title, onRename }: { title: string; onRename: (title: string) => void }) {
  const [text, setText] = useState<string | null>(null)  // 고치는 중인 글 (없으면 지금 제목을 보인다)
  const latest = useRef<string | null>(null)  // 같은 글 — 다시 그려지기 전에 저장이 잇달아 불려도 최신
  const edit = (v: string | null) => { latest.current = v; setText(v) }
  const commit = () => {
    const next = latest.current?.replace(/\s+/g, ' ').trim()
    edit(null)
    if (next && next !== title) onRename(next)
  }
  // 빈 칸이나 다른 블록을 누르면 blur 보다 먼저 칸이 사라질 수 있다 — 그때도 저장한다
  const onLeave = useRef(commit)
  onLeave.current = commit
  useEffect(() => () => onLeave.current(), [])

  return (
    <textarea
      className="cal-panel-title cal-proposal-title"
      rows={1}
      aria-label={L.event.title}
      value={text ?? title}
      onChange={e => edit(e.target.value)}
      onKeyDown={e => {
        if (e.key === 'Enter') commit()
        else if (e.key === 'Escape') edit(null)
        else return
        e.preventDefault()
        // 다 고쳤으면 포커스를 고른 블록으로 돌려준다 (스크롤해 안 보여도 화면은 움직이지 않게)
        e.currentTarget.blur()
        document.querySelector<HTMLElement>(SELECTED_ITEM)?.focus({ preventScroll: true })
      }}
      onBlur={commit}
    />
  )
}

// 제안을 확정한 블록의 '작업' — 블록을 고르면 제안 상세와 같은 자리에 뜬다. 제목은 여기서도 고친다 (시각·색은 달력 막대에서).
// 블록마다 key 를 달리 줄 것 — 고치던 제목이 다른 블록으로 넘어가지 않게
export function WorkPanel({ title, work, onRename, onClose }: { title: string; work: ActivityProposal['parts']; onRename: (title: string) => void; onClose: () => void }) {
  return (
    <section className="cal-proposal" onPointerDown={e => e.stopPropagation()}>
      <div className="cal-proposal-head">
        <span className="cal-proposal-kicker">{L.proposal.workKicker}</span>
        <button className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
      </div>
      {VIEW_ONLY ? <div className="cal-panel-title cal-proposal-title">{title}</div> : <WorkTitle title={title} onRename={onRename} />}
      <WorkRow parts={work} />
    </section>
  )
}

// 코딩 작업 제안의 상세 — 2일 보기 오른쪽 일기 칸 위에 뜬다.
// 이름을 고쳐 확정하면 완료된 시간 블록이 되고, 무시하면 다시 뜨지 않는다.
export function ProposalPanel({ proposal: p, index, count, onStep, onAccept, onDismiss, dayCount, onDismissDay, onClose }: Props) {
  const [name, setName] = useState(p.name)
  useEffect(() => setName(p.name), [p.id, p.name])

  const accept = () => onAccept(name.replace(/\s+/g, ' ').trim() || p.name)
  // 무시는 되돌릴 수 없으므로 한 번 묻는다
  const dismissDay = () => { if (window.confirm(L.proposal.dismissDayConfirm(dayCount))) onDismissDay() }

  return (
    <section className="cal-proposal" onPointerDown={e => e.stopPropagation()}>
      <div className="cal-proposal-head">
        <span className="cal-proposal-kicker">{L.proposal.kicker}</span>
        {/* 다른 날·화면 밖에 있어 안 보이는 제안으로 건너간다 */}
        {count > 1 && (
          <div className="cal-proposal-step">
            <button className="cal-icon-btn" onClick={() => onStep(-1)} disabled={index <= 0} title={L.proposal.prev} aria-label={L.proposal.prev}><Icon name="left" /></button>
            <span>{index + 1} / {count}</span>
            <button className="cal-icon-btn" onClick={() => onStep(1)} disabled={index >= count - 1} title={L.proposal.next} aria-label={L.proposal.next}><Icon name="right" /></button>
          </div>
        )}
        {dayCount > 1 && <button className="cal-proposal-dismiss-day" onClick={dismissDay}>{L.proposal.dismissDay}</button>}
        <button className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
      </div>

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
        <span className="cal-proposal-value">{timeRange(parseTime(p.start), parseTime(p.end))}{p.estimated && <span className="cal-proposal-estimated">{L.proposal.estimated}</span>}</span>
      </div>
      <WorkRow parts={p.parts} />

      <div className="cal-proposal-actions">
        <button className="cal-proposal-accept" onClick={accept}>{L.proposal.confirm}</button>
        <button className="cal-proposal-dismiss" onClick={onDismiss}>{L.proposal.dismiss}</button>
      </div>
      {p.estimated && <div className="cal-proposal-note">{L.proposal.estimatedNote}</div>}
      <div className="cal-proposal-note">{L.proposal.note}</div>
    </section>
  )
}
