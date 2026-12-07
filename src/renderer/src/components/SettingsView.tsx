import { useEffect, useState } from 'react'
import { useActivityLabels } from '../hooks/useActivityLabels'
import { useAuth } from '../hooks/useAuth'
import { clearCloudData } from '../lib/firestoreSync'
import { ACTIVITIES } from '../types/planner'
export function SettingsView() {
  const { overrides, setLabel } = useActivityLabels()
  const { user, loading: authLoading, error: authError, login, logout } = useAuth()
  const [autoLaunch, setAutoLaunch] = useState(false)

  useEffect(() => {
    window.api.getAutoLaunch().then(setAutoLaunch)
  }, [])

  const toggleAutoLaunch = async (enabled: boolean) => {
    const result = await window.api.setAutoLaunch(enabled)
    setAutoLaunch(result)
  }

  const handleClear = async () => {
    const confirmed = await window.api.clearAllData()
    if (!confirmed) return
    try {
      if (user) await clearCloudData(user.uid)
    } catch {
      // 클라우드 삭제 실패 시 다음 동기화에서 데이터가 되살아날 수 있어 알림
      alert('클라우드 데이터 삭제에 실패했어요. 네트워크 상태를 확인하고 다시 시도해주세요.')
    } finally {
      window.location.reload()
    }
  }

  return (
    <div className="settings-view">
      <div className="settings-section">
        <div className="settings-title">my space</div>
        <div className="settings-sub">개인 기록 앱</div>
      </div>

      {/* 계정 */}
      <div className="settings-group">
        <div className="settings-group-title">계정</div>
        <div className="settings-section">
          <div className="settings-label">동기화</div>
          {authLoading ? (
            <div className="settings-value">...</div>
          ) : user ? (
            <>
              <div className="settings-value">{user.email}</div>
              <button className="settings-danger-btn" style={{ marginTop: 6 }} onClick={logout}>
                로그아웃
              </button>
            </>
          ) : (
            <>
              <button className="settings-sync-btn" onClick={login}>
                Google로 로그인
              </button>
              {authError && <div className="settings-sub" style={{ color: 'red' }}>{authError}</div>}
            </>
          )}
          <div className="settings-sub">
            겹치는 데이터가 있다면 로컬 기준으로 동기화됩니다. 업로드된 데이터를 소실할 수 있습니다.
          </div>
        </div>
      </div>

      {/* 플래너 */}
      <div className="settings-group">
        <div className="settings-group-title">플래너</div>
        <div className="settings-section">
          <div className="settings-label">태그 이름</div>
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
          <div className="settings-info-row">
            <div>
              <div className="settings-label">버전</div>
              <div className="settings-value">{__APP_VERSION__}</div>
            </div>
            <div>
              <div className="settings-label">데이터</div>
              <div className="settings-value">{user ? '로컬 + 클라우드' : '로컬 저장'}</div>
            </div>
          </div>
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
