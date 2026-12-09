import { useEffect, useState } from 'react'

export function SettingsView() {
  const [autoLaunch, setAutoLaunch] = useState(false)
  const [activityOn, setActivityOn] = useState(false)

  useEffect(() => {
    window.api.getAutoLaunch().then(setAutoLaunch)
    window.api.getActivityEnabled().then(setActivityOn)
  }, [])

  const toggleActivity = async (enabled: boolean) => {
    setActivityOn(await window.api.setActivityEnabled(enabled))
  }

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
          <label className="settings-toggle-row">
            <input
              type="checkbox"
              checked={activityOn}
              onChange={(e) => toggleActivity(e.target.checked)}
            />
            <span className="settings-label">Claude Code로 한 일 제안</span>
          </label>
          <div className="settings-sub">
            Claude Code로 작업한 시간을 일 보기에 블록으로 제안해요. 켜면 이 컴퓨터의 Claude Code 대화 기록에서
            내가 보낸 글을 읽고, 그 일부를 내 Claude Code로 보내 이름을 요약해요. 요약할 때 Claude 사용량이 조금 들어요.
          </div>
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
