import { useEffect, useState } from 'react'

export function SettingsView() {
  const [autoLaunch, setAutoLaunch] = useState(false)

  useEffect(() => {
    window.api.getAutoLaunch().then(setAutoLaunch)
  }, [])

  const toggleAutoLaunch = async (enabled: boolean) => {
    const result = await window.api.setAutoLaunch(enabled)
    setAutoLaunch(result)
  }

  const handleClear = async () => {
    if (await window.api.clearAllData()) window.location.reload()
  }

  return (
    <div className="settings-view">
      <div className="settings-section">
        <div className="settings-title">my space</div>
        <div className="settings-sub">개인 기록 앱</div>
      </div>

      {/* 앱 */}
      <div className="settings-group">
        <div className="settings-group-title">앱</div>
        <div className="settings-section">
          <label className="settings-toggle-row">
            <input
              type="checkbox"
              checked={autoLaunch}
              onChange={(e) => toggleAutoLaunch(e.target.checked)}
            />
            <span className="settings-label">컴퓨터 시작 시 자동 실행</span>
          </label>
        </div>
        <div className="settings-section">
          <div className="settings-label">버전</div>
          <div className="settings-value">{__APP_VERSION__}</div>
        </div>
        <div className="settings-section">
          <div className="settings-label">기록 관리</div>
          <button className="settings-danger-btn" onClick={handleClear}>
            모든 기록 초기화
          </button>
        </div>
      </div>
    </div>
  )
}
