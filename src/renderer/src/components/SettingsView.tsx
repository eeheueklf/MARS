import { useEffect, useState } from 'react'
import { EVENT_COLORS } from '../types/todo'
import { ACTIVITIES } from '../types/planner'
import { usePalette } from '../hooks/usePalette'

export function SettingsView() {
  const [autoLaunch, setAutoLaunch] = useState(false)
  const [activityOn, setActivityOn] = useState(false)
  const palette = usePalette()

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

      {/* 색 */}
      <div className="settings-group">
        <div className="settings-group-title">색</div>
        <div className="settings-section">
          <div className="settings-colors">
            {EVENT_COLORS.map(c => (
              <input
                key={c}
                type="color"
                className="settings-color"
                value={palette.colorOf(c)}
                onChange={e => palette.setColor(c, e.target.value)}
                title={ACTIVITIES.find(a => a.color === c)?.label}
              />
            ))}
          </div>
          <div className="settings-sub">
            일정·시간 블록·플래너에 쓰는 색이에요. 눌러서 바꾸면 그 색으로 칠해 둔 것이 모두 같이 바뀌어요.
          </div>
          {palette.changed && <button className="settings-btn" onClick={palette.reset}>기본 색으로</button>}
        </div>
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
            Claude Code로 작업한 시간을 일 보기에 블록으로 제안하고, 작업하는 동안에는 위쪽에 '작업 중'을 띄워요. 켜면 이 컴퓨터의 Claude Code 대화 기록에서
            내가 보낸 글을 읽고, 그 일부를 내 Claude Code로 보내 이름을 요약해요. 요약할 때 Claude 사용량이 조금 들어요.
          </div>
        </div>
        <div className="settings-section">
          <div className="settings-label">다른 PC 기록 보기</div>
          {window.api.viewFolder ? (
            <>
              <div className="settings-value">{window.api.viewFolder}</div>
              <button className="settings-btn" onClick={() => window.api.clearViewFolder()}>보기 끝내기</button>
            </>
          ) : (
            <button className="settings-btn" onClick={() => window.api.chooseViewFolder()}>폴더 선택</button>
          )}
          <div className="settings-sub">
            폴더 동기화 도구로 받아 온 다른 PC의 MARS 기록 폴더를 읽기만 해요. 켜져 있는 동안은 고치거나 추가할 수 없고,
            이 컴퓨터의 기록은 그대로 남아요. 켜고 끌 때 앱이 다시 시작돼요.
          </div>
        </div>
        <div className="settings-section">
          <div className="settings-label">버전</div>
          <div className="settings-value">{__APP_VERSION__}</div>
        </div>
        {!window.api.viewFolder && (
          <div className="settings-section">
            <div className="settings-label">기록 관리</div>
            <button className="settings-danger-btn" onClick={handleClear}>
              모든 기록 초기화
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
