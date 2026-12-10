import { ReactNode, useEffect, useId, useRef, useState } from 'react'
import { EVENT_COLORS, ThemeSource } from '../types/todo'
import { ACTIVITIES } from '../types/planner'
import { usePalette } from '../hooks/usePalette'
import { useWeekStart } from '../hooks/useWeekStart'
import { setWeekStartDay, WeekStartDay } from '../utils/date'

const THEMES: { id: ThemeSource; label: string }[] = [
  { id: 'system', label: '시스템' },
  { id: 'light', label: '밝게' },
  { id: 'dark', label: '어둡게' },
]

// Claude Code 제안 기간(일) — main/ipc.ts 가 1~30일만 받는다
const ACTIVITY_DAY_CHOICES = [3, 7, 14, 30]

const WEEK_STARTS: { id: WeekStartDay; label: string }[] = [
  { id: 0, label: '일요일' },
  { id: 1, label: '월요일' },
]

/** 이름 옆 ⓘ — 누르면 자세한 설명을 말풍선으로 띄운다. 바깥을 누르거나 Esc 를 누르면 닫는다.
 *  핵심 한 줄은 늘 보이게 Row 의 desc 로 쓰고, 여기엔 그 밖의 설명만 둔다. */
function Info({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <span className="settings-info" ref={ref}>
      <button
        type="button"
        className={`settings-info-btn${open ? ' open' : ''}`}
        aria-label={`${label} 설명`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(o => !o)}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.25" />
          <line x1="8" y1="7.25" x2="8" y2="11" />
          <circle cx="8" cy="5" r="0.6" className="dot" />
        </svg>
      </button>
      {open && <div id={id} className="settings-info-pop" role="note">{children}</div>}
    </span>
  )
}

/** 제목 아래 카드 한 장 — 안의 Row 들은 구분선으로 나뉜다. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-group">
      <h3 className="settings-group-title">{title}</h3>
      <div className="settings-card">{children}</div>
    </section>
  )
}

/** 설정 한 줄 — 왼쪽에 이름(+ⓘ), 오른쪽에 짧은 조작. 설명은 이름 아래, 넓은 조작(children)은 그 아래 줄 너비로. */
function Row({ title, info, desc, control, children }: {
  title: string
  info?: ReactNode
  desc?: ReactNode
  control?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="settings-row">
      <div className="settings-row-head">
        <span className="settings-row-title">{title}</span>
        {info && <Info label={title}>{info}</Info>}
        {control && <div className="settings-row-control">{control}</div>}
      </div>
      {desc && <div className="settings-row-desc">{desc}</div>}
      {children}
    </div>
  )
}

function Segmented<T extends string | number>({ label, options, value, onChange, fill }: {
  label: string
  options: { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  fill?: boolean
}) {
  return (
    <div className={`cal-seg settings-seg${fill ? ' fill' : ''}`} role="radiogroup" aria-label={label}>
      {options.map(o => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          className={value === o.id ? 'active' : ''}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="cal-switch">
      <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} aria-label={label} />
      <span />
    </label>
  )
}

export function SettingsView() {
  const [autoLaunch, setAutoLaunch] = useState(false)
  const [activityOn, setActivityOn] = useState(false)
  const [activityDays, setActivityDays] = useState(7)
  const [theme, setTheme] = useState<ThemeSource>('system')
  const palette = usePalette()
  const weekStart = useWeekStart()
  const viewFolder = window.api.viewFolder

  useEffect(() => {
    window.api.getAutoLaunch().then(setAutoLaunch)
    window.api.getActivityEnabled().then(setActivityOn)
    window.api.getActivityDays().then(setActivityDays)
    window.api.getTheme().then(setTheme)
  }, [])

  const toggleActivity = async (enabled: boolean) => setActivityOn(await window.api.setActivityEnabled(enabled))
  const chooseActivityDays = async (days: number) => setActivityDays(await window.api.setActivityDays(days))
  const chooseTheme = async (source: ThemeSource) => setTheme(await window.api.setTheme(source))
  const toggleAutoLaunch = async (enabled: boolean) => setAutoLaunch(await window.api.setAutoLaunch(enabled))
  const handleClear = async () => {
    if (await window.api.clearAllData()) window.location.reload()
  }

  return (
    <div className="settings-view">
      <Group title="모양">
        <Row title="테마" desc="'시스템'은 Windows의 밝은·어두운 모드를 따라가요.">
          <Segmented label="테마" options={THEMES} value={theme} onChange={chooseTheme} fill />
        </Row>
        <Row
          title="색"
          desc="바꾸면 그 색으로 칠한 일정·블록이 모두 바뀌어요."
          control={palette.changed && (
            <button type="button" className="settings-link" onClick={palette.reset}>기본으로</button>
          )}
        >
          <div className="settings-colors">
            {EVENT_COLORS.map(c => {
              const name = ACTIVITIES.find(a => a.color === c)?.label
              return (
                <input
                  key={c}
                  type="color"
                  className="settings-color"
                  value={palette.colorOf(c)}
                  onChange={e => palette.setColor(c, e.target.value)}
                  title={name}
                  aria-label={name ? `${name} 색` : '색'}
                />
              )
            })}
          </div>
        </Row>
      </Group>

      <Group title="달력">
        <Row
          title="한 주 시작"
          control={<Segmented label="한 주 시작 요일" options={WEEK_STARTS} value={weekStart} onChange={setWeekStartDay} />}
        />
      </Group>

      <Group title="Claude Code">
        <Row
          title="한 일 제안"
          info={<>
            작업하는 동안에는 위쪽에 '작업 중'을 띄워요. 켜면 이 컴퓨터의 Claude Code 대화 기록에서 내가 보낸 글을 읽고,
            그 일부를 내 Claude Code로 보내 이름을 요약해요. 기간을 길게 잡으면 처음 한 번 요약할 구간이 많아져요.
          </>}
          desc="작업한 시간을 블록으로 제안해요. 이름을 요약할 때 Claude 사용량이 조금 들어요."
          control={<Switch label="Claude Code로 한 일 제안" checked={activityOn} onChange={toggleActivity} />}
        >
          {activityOn && (
            <Segmented
              label="제안 기간"
              options={ACTIVITY_DAY_CHOICES.map(d => ({ id: d, label: `${d}일` }))}
              value={activityDays}
              onChange={chooseActivityDays}
              fill
            />
          )}
        </Row>
      </Group>

      <Group title="앱">
        <Row
          title="시작할 때 열기"
          desc="컴퓨터를 켜면 MARS가 자동으로 열려요."
          control={<Switch label="컴퓨터 시작 시 자동 실행" checked={autoLaunch} onChange={toggleAutoLaunch} />}
        />
        <Row
          title="다른 PC 기록 보기"
          info={<>
            폴더 동기화 도구로 받아 온 다른 PC의 MARS 기록 폴더를 골라요. 보는 동안은 고치거나 추가할 수 없고,
            이 컴퓨터의 기록은 그대로 남아요. 켜고 끌 때 앱이 다시 시작돼요.
          </>}
          desc={viewFolder ? <span className="settings-path" title={viewFolder}>{viewFolder}</span> : '다른 PC의 기록을 읽기만 해요.'}
          control={viewFolder
            ? <button type="button" className="settings-btn" onClick={() => window.api.clearViewFolder()}>끝내기</button>
            : <button type="button" className="settings-btn" onClick={() => window.api.chooseViewFolder()}>폴더 선택</button>}
        />
      </Group>

      {!viewFolder && (
        <Group title="기록">
          <Row
            title="모든 기록 지우기"
            desc="일정·할 일·메모·노트·일기·플래너를 지워요. 설정은 남아요."
            control={<button type="button" className="settings-danger-btn" onClick={handleClear}>지우기</button>}
          />
        </Group>
      )}

      <div className="settings-footer">MARS {__APP_VERSION__}</div>
    </div>
  )
}
