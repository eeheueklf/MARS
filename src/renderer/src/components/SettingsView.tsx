import { useRef, useState } from 'react'
import { ACTIVITIES, ActivityType } from '../types/planner'
import { useActivityLabels } from '../hooks/useActivityLabels'
import { useDeskcal } from '../hooks/useDeskcal'

const HOURS = Array.from({ length: 16 }, (_, i) => i + 7) // 7~22
const MINUTES = [0, 10, 20, 30, 40, 50]

function timeKey(h: number, m: number) {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function SettingsView() {
  const {
    overrides, setLabel,
    labels, defaultPlan, setDefaultPlanBlock, clearDefaultPlan,
  } = useActivityLabels()
  const { enabled: deskcalEnabled, toggle: toggleDeskcal } = useDeskcal()
  const [selected, setSelected] = useState<ActivityType>('study')
  const isDragging = useRef(false)
  const dragFill = useRef<ActivityType | null>(null)

  const handleClear = async () => {
    await window.api.clearAllData()
  }

  const handleMouseDown = (time: string, e: React.MouseEvent) => {
    e.preventDefault()
    isDragging.current = true
    if (defaultPlan[time] === selected) {
      dragFill.current = null
      setDefaultPlanBlock(time, null)
    } else {
      dragFill.current = selected
      setDefaultPlanBlock(time, selected)
    }
  }

  const handleMouseEnter = (time: string) => {
    if (!isDragging.current) return
    setDefaultPlanBlock(time, dragFill.current)
  }

  const stopDrag = () => { isDragging.current = false }

  return (
    <div className="settings-view">
      <div className="settings-section">
        <div className="settings-title">my space</div>
        <div className="settings-sub">개인 기록 앱</div>
      </div>
      <div className="settings-section">
        <div className="settings-label">버전</div>
        <div className="settings-value">1.5.0</div>
      </div>
      <div className="settings-section">
        <div className="settings-label">데이터</div>
        <div className="settings-value">로컬 저장</div>
      </div>
      <div className="settings-section">
        <label className="settings-toggle-row">
          <input
            type="checkbox"
            checked={deskcalEnabled}
            onChange={(e) => toggleDeskcal(e.target.checked)}
          />
          <span className="settings-label">바탕화면 달력 표시</span>
        </label>
        <div className="settings-sub">
          바탕화면에 큰 달력을 깔아놔요. 다른 창에 자연스럽게 가려집니다.
        </div>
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
        <div className="settings-label">하루 루틴 미리 설정하기</div>
        <div className="settings-routine-palette">
          {ACTIVITIES.map(a => (
            <button
              key={a.id}
              className={`planner-palette-btn${selected === a.id ? ' active' : ''}`}
              style={{ '--act-color': a.color } as React.CSSProperties}
              onClick={() => setSelected(a.id)}
            >
              {labels[a.id]}
            </button>
          ))}
        </div>
        <div
          className="settings-routine-grid"
          onMouseUp={stopDrag}
          onMouseLeave={stopDrag}
        >
          {HOURS.map(h => (
            <div key={h} className="planner-hour-row">
              <span className="planner-hour-label">{h}</span>
              <div className="planner-block-row">
                {MINUTES.map(m => {
                  const key = timeKey(h, m)
                  const id = defaultPlan[key]
                  const act = id ? ACTIVITIES.find(a => a.id === id) : undefined
                  return (
                    <div
                      key={m}
                      className={`planner-block${id ? ' filled default' : ''}`}
                      style={act ? { backgroundColor: `${act.color}30` } : undefined}
                      onMouseDown={(e) => handleMouseDown(key, e)}
                      onMouseEnter={() => handleMouseEnter(key)}
                    />
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="settings-routine-actions">
          <button className="settings-routine-reset" onClick={clearDefaultPlan}>
            초기화
          </button>
        </div>
        <div className="settings-sub">
          매일 플래너에 연하게 미리 표시되는 루틴이에요. 같은 색을 다시 누르면 지워집니다.
        </div>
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
