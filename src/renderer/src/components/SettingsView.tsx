export function SettingsView() {
  return (
    <div className="settings-view">
      <div className="settings-section">
        <div className="settings-title">my space</div>
        <div className="settings-sub">개인 기록 앱</div>
      </div>
      <div className="settings-section">
        <div className="settings-label">버전</div>
        <div className="settings-value">1.0.0</div>
      </div>
      <div className="settings-section">
        <div className="settings-label">데이터</div>
        <div className="settings-value">로컬 저장</div>
      </div>
    </div>
  )
}
