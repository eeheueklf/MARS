import { ACTIVITIES } from '../types/planner'
import { useActivityLabels } from '../hooks/useActivityLabels'

export function SettingsView() {
  const { overrides, setLabel } = useActivityLabels()

  const handleClear = async () => {
    await window.api.clearAllData()
  }

  return (
    <div className="settings-view">
      <div className="settings-section">
        <div className="settings-title">my space</div>
        <div className="settings-sub">개인 기록 앱</div>
      </div>
      <div className="settings-section">
        <div className="settings-label">버전</div>
        <div className="settings-value">1.2.0</div>
      </div>
      <div className="settings-section">
        <div className="settings-label">데이터</div>
        <div className="settings-value">로컬 저장</div>
      </div>
      <div className="settings-section">
        <div className="settings-label">플래너 태그 이름</div>
        <div className="settings-tag-list">
          {ACTIVITIES.map(a => (
            <div key={a.id} className="settings-tag-row">
              <span className="settings-tag-dot" style={{ background: a.color }} />
              <input
                className="settings-tag-input"
                type="text"
                value={overrides[a.id] ?? ''}
                placeholder={a.label}
                maxLength={10}
                onChange={(e) => setLabel(a.id, e.target.value)}
              />
            </div>
          ))}
        </div>
        <div className="settings-sub">비워두면 기본 이름을 사용해요.</div>
      </div>
      <div className="settings-section">
        <div className="settings-label">기록 관리</div>
        <button className="settings-danger-btn" onClick={handleClear}>
          모든 기록 초기화
        </button>
        <div className="settings-sub">
          할 일·메모·일기·플래너가 모두 삭제됩니다. 되돌릴 수 없어요.
        </div>
      </div>
    </div>
  )
}
