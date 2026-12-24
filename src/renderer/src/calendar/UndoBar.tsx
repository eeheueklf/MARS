import { L } from '../i18n'

interface Props {
  name: string | undefined         // 방금 지운 것의 이름 — 없으면 알림을 감춘다
  changed?: boolean                // 지운 것이 아니라 바꾼 것
  count: number                    // 되돌릴 수 있는 것 모두 — 둘 이상이면 뒤에 종이가 겹쳐 보인다
  onUndo: () => void
  onHold: (held: boolean) => void  // 마우스나 포커스가 있는 동안 사라지지 않게
}

// 방금 지우거나 바꾼 것을 되돌리는 알림 — 달력 막대 바로 위. 바깥 칸은 늘 두어 화면 낭독기가 새 글을 읽게 한다
export function UndoBar({ name, changed, count, onUndo, onHold }: Props) {
  return (
    <div className="cal-undo-area" role="status">
      {name !== undefined && (
        <div
          className={`cal-undo${count > 1 ? ' stacked' : ''}${count > 2 ? ' deep' : ''}`}
          onPointerDown={e => e.stopPropagation()}
          onMouseEnter={() => onHold(true)}
          onMouseLeave={() => onHold(false)}
          onFocus={() => onHold(true)}
          onBlur={() => onHold(false)}
        >
          {name && <span className="cal-undo-name">{name}</span>}
          <span>{changed ? L.undo.changed : L.undo.deleted}</span>
          {count > 1 && <span className="cal-undo-more">{L.undo.more(count - 1)}</span>}
          <button className="cal-undo-btn" onClick={onUndo} title="Ctrl+Z">{L.undo.undo}</button>
        </div>
      )}
    </div>
  )
}
