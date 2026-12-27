import { ReactNode, useEffect, useId, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { EVENT_COLORS } from '../types/todo'
import type { RemindMinutes, ThemeSource, WeekStartDay } from '../../../shared/settings'
import type { LanguageSetting } from '../../../shared/i18n'
import { usePalette } from '../hooks/usePalette'
import { useDismiss } from '../hooks/useDismiss'
import { formatShortDate } from '../utils/date'
import { showsHolidays, updateSettings, useSettings } from '../hooks/useSettings'
import type { ClaudeHealth, GithubStatus } from '../../../shared/claude'

// 코딩 작업 제안 기간(일) — main/ipc.ts 가 1~30일만 받는다
const ACTIVITY_DAY_CHOICES = [3, 7, 14, 30]

/** 이름 옆 ⓘ — 누르면 자세한 설명을 말풍선으로 띄운다. 바깥을 누르거나 Esc 를 누르면 닫는다.
 *  핵심 한 줄은 늘 보이게 Row 의 desc 로 쓰고, 여기엔 그 밖의 설명만 둔다. */
function Info({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)
  const id = useId()

  useDismiss(ref, open, () => setOpen(false))

  return (
    <span ref={ref}>
      <button
        type="button"
        className={`settings-info-btn${open ? ' open' : ''}`}
        aria-label={L.settings.about(label)}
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
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-group">
      <h3 className="settings-group-title">{title}</h3>
      <div className="settings-card">{children}</div>
    </section>
  )
}

/** 설정 한 줄 — 왼쪽에 이름(+ⓘ), 오른쪽에 짧은 조작. 설명은 이름 아래, 넓은 조작(children)은 그 아래 줄 너비로. */
function Row({ title, info, desc, control, children, warn }: {
  title: string
  info?: ReactNode
  desc?: ReactNode
  control?: ReactNode
  children?: ReactNode
  warn?: boolean  // 경고 줄 — 이름을 빨갛게
}) {
  return (
    <div className={`settings-row${warn ? ' warn' : ''}`} role={warn ? 'alert' : undefined}>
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

function Segmented<T extends string | number>({ label, options, value, onChange }: {
  label: string
  options: { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
}) {
  return (
    <div className="cal-seg settings-seg" role="radiogroup" aria-label={label}>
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

interface Props {
  repeats: number          // 반복하는 할 일과 일정의 수
  backFromRepeats: boolean  // 반복 관리에서 돌아왔나 — 그 줄로 돌아간다
  onRepeats: () => void
}

export function SettingsView({ repeats, backFromRepeats, onRepeats }: Props) {
  const [autoLaunch, setAutoLaunch] = useState(false)
  const { theme, language, weekStart, usageEnabled: usageOn, activityEnabled: activityOn, activityDays, activityNotify, githubEnabled, remindMinutes } = useSettings()
  const holidays = showsHolidays(useSettings())
  const S = L.settings
  const themes: { id: ThemeSource; label: string }[] = [
    { id: 'system', label: S.system },
    { id: 'light', label: S.light },
    { id: 'dark', label: S.dark },
  ]
  // 언어 이름은 그 언어로 적는다
  const languages: { id: LanguageSetting; label: string }[] = [
    { id: 'system', label: S.system },
    { id: 'ko', label: '한국어' },
    { id: 'en', label: 'English' },
  ]
  const weekStarts: { id: WeekStartDay; label: string }[] = [
    { id: 0, label: S.sunday },
    { id: 1, label: S.monday },
  ]
  const reminds: { id: RemindMinutes; label: string }[] = [
    { id: 0, label: S.off },
    ...([5, 10, 30] as const).map(id => ({ id, label: L.date.duration(id) })),
  ]
  const palette = usePalette()
  const viewFolder = window.api.viewFolder

  useEffect(() => {
    window.api.getAutoLaunch().then(setAutoLaunch)
  }, [])

  // Claude Code 기록을 제대로 읽고 있나 — 열 때 한 번
  const [claudeHealth, setClaudeHealth] = useState<ClaudeHealth | null>(null)
  useEffect(() => {
    let alive = true
    window.api.loadClaudeHealth().then(h => { if (alive) setClaudeHealth(h) }).catch(() => {})
    return () => { alive = false }
  }, [])

  // GitHub 을 읽고 있나 — 열 때와 켰을 때. 읽는 동안은 null
  const [github, setGithub] = useState<GithubStatus | null>(null)
  const githubOn = activityOn && githubEnabled && !viewFolder
  useEffect(() => {
    setGithub(null)
    if (!githubOn) return
    let alive = true
    window.api.loadGithubStatus().then(s => { if (alive) setGithub(s) }).catch(() => {})
    return () => { alive = false }
  }, [githubOn, activityDays])
  const githubState = !githubOn ? null
    : !github || github.status === 'off' ? S.githubReading
    : github.status === 'ok' ? S.githubOk(github.login ?? '', github.repos.map(r => r.split('/')[1]))
    : { 'no-cli': S.githubNoCli, 'signed-out': S.githubSignedOut, failed: S.githubFailed }[github.status]

  // 백업 — 고르지 않으면 가장 최근 것
  const [backups, setBackups] = useState<string[]>([])
  const [backup, setBackup] = useState('')
  useEffect(() => {
    let alive = true
    window.api.listBackups().then(b => { if (alive) setBackups(b) }).catch(() => {})
    return () => { alive = false }
  }, [])
  const backupLabel = (name: string) => {
    const [day, time] = name.split('_')
    return time ? `${formatShortDate(day)} ${S.backupBefore(`${time.slice(0, 2)}:${time.slice(2, 4)}`)}` : formatShortDate(day)
  }
  const handleRestore = async () => {
    if (await window.api.restoreBackup(backup || backups[0])) window.location.reload()
  }

  const toggleActivity = (activityEnabled: boolean) => updateSettings({ activityEnabled })
  const chooseActivityDays = (activityDays: number) => updateSettings({ activityDays })
  const chooseTheme = (theme: ThemeSource) => updateSettings({ theme })
  const toggleAutoLaunch = async (enabled: boolean) => setAutoLaunch(await window.api.setAutoLaunch(enabled))
  const handleClear = async () => {
    if (await window.api.clearAllData()) window.location.reload()
  }

  return (
    <div className="settings-view">
      <Group title={S.appearance}>
        <Row
          title={S.theme}
          desc={S.themeDesc}
          control={<Segmented label={S.theme} options={themes} value={theme} onChange={chooseTheme} />}
        />
        <Row
          title={S.language}
          desc={S.languageDesc}
          control={<Segmented label={S.language} options={languages} value={language} onChange={language => updateSettings({ language })} />}
        />
        <Row
          title={L.common.color}
          desc={S.colorsDesc}
        >
          <div className="settings-colors">
            {EVENT_COLORS.map(c => (
              <div key={c} className="settings-color-card">
                <input
                  type="color"
                  className="settings-color"
                  value={palette.colorOf(c)}
                  onChange={e => palette.setColor(c, e.target.value)}
                  aria-label={S.colorOf(palette.labelOf(c))}
                />
                <input
                  type="text"
                  className={`settings-color-name${S.colorDefaultNames[c] ? ' named' : ''}`}
                  value={palette.customName(c)}
                  placeholder={S.colorDefaultNames[c] ?? S.colorNamePlaceholder}
                  maxLength={20}
                  onChange={e => palette.setName(c, e.target.value)}
                  aria-label={S.colorNameOf(S.colorNames[c])}
                />
                {/* 이 색만 처음대로 — 바꾼 색에만 보인다 */}
                {palette.changedOne(c) && (
                  <button
                    type="button"
                    className="settings-color-reset"
                    onClick={() => palette.resetOne(c)}
                    title={S.resetColor}
                    aria-label={S.resetColorOf(palette.labelOf(c))}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true">
                      <path d="M3.5 8a4.5 4.5 0 1 0 1.4-3.3M3.2 2.8v2.4h2.4" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </div>
        </Row>
      </Group>

      <Group title={S.calendar}>
        <Row
          title={S.weekStart}
          control={<Segmented label={S.weekStartLabel} options={weekStarts} value={weekStart} onChange={weekStart => updateSettings({ weekStart })} />}
        />
        <Row
          title={S.holidays}
          desc={S.holidaysDesc}
          control={<Switch label={S.holidays} checked={holidays} onChange={holidays => updateSettings({ holidays })} />}
        />
        <Row
          title={S.remind}
          desc={S.remindDesc}
          control={<Segmented label={S.remind} options={reminds} value={remindMinutes} onChange={remindMinutes => updateSettings({ remindMinutes })} />}
        />
        <button type="button" className="settings-row settings-link" autoFocus={backFromRepeats} onClick={onRepeats}>
          <span className="settings-row-head">
            <span className="settings-row-title">{L.repeat.manage}</span>
            <span className="settings-row-control">{L.repeat.count(repeats)}<Icon name="right" /></span>
          </span>
          <span className="settings-row-desc">{L.repeat.manageDesc}</span>
        </button>
      </Group>

      <Group title={S.coding}>
        {claudeHealth && claudeHealth.status !== 'ok' && (
          <Row
            warn
            title={S.claudeHealthTitle}
            info={S.claudeHealthInfo}
            desc={claudeHealth.status === 'missing'
              ? <>{S.claudeMissingDesc}<span className="settings-path" title={claudeHealth.dir}>{claudeHealth.dir}</span></>
              : S.claudeUnreadableDesc}
          />
        )}
        <Row
          title={S.usage}
          info={S.usageInfo}
          desc={S.usageDesc}
          control={<Switch label={S.usageSwitch} checked={usageOn} onChange={usageEnabled => updateSettings({ usageEnabled })} />}
        />
        <Row
          title={S.activity}
          info={S.activityInfo}
          desc={S.activityDesc}
          control={<Switch label={S.activitySwitch} checked={activityOn} onChange={toggleActivity} />}
        >
          {activityOn && (
            <Segmented
              label={S.activityPeriod}
              options={ACTIVITY_DAY_CHOICES.map(d => ({ id: d, label: L.date.days(d) }))}
              value={activityDays}
              onChange={chooseActivityDays}
            />
          )}
        </Row>
        {activityOn && (
          <Row
            title={S.activityNotify}
            desc={S.activityNotifyDesc}
            control={<Switch label={S.activityNotify} checked={activityNotify} onChange={activityNotify => updateSettings({ activityNotify })} />}
          />
        )}
        {activityOn && !viewFolder && (
          <Row
            title={S.github}
            info={S.githubInfo}
            desc={<>{S.githubDesc}{githubState && <span className="settings-status" role="status">{githubState}</span>}</>}
            control={<Switch label={S.github} checked={githubEnabled} onChange={githubEnabled => updateSettings({ githubEnabled })} />}
          />
        )}
      </Group>

      <Group title={S.app}>
        <Row
          title={S.autoLaunch}
          desc={S.autoLaunchDesc}
          control={<Switch label={S.autoLaunchSwitch} checked={autoLaunch} onChange={toggleAutoLaunch} />}
        />
        <Row
          title={S.viewFolder}
          info={<>
            <p>{S.viewInfo}</p>
            <p>{S.viewInfoSync[0]}<code>settings.json</code>{S.viewInfoSync[1]}</p>
          </>}
          desc={viewFolder ? <span className="settings-path" title={viewFolder}>{viewFolder}</span> : S.viewDesc}
          control={viewFolder
            ? <button type="button" className="settings-btn" onClick={() => window.api.clearViewFolder()}>{S.viewStop}</button>
            : <button type="button" className="settings-btn" onClick={() => window.api.chooseViewFolder()}>{S.viewChoose}</button>}
        />
      </Group>

      {!viewFolder && (
        <Group title={S.records}>
          <Row
            title={S.dataFolder}
            desc={S.dataFolderDesc}
            control={<button type="button" className="settings-btn" onClick={() => window.api.openDataFolder()}>{S.dataFolderOpen}</button>}
          />
          <Row
            title={S.backup}
            desc={S.backupDesc}
            control={backups.length === 0 ? <span className="settings-row-desc">{S.backupNone}</span> : <div className="settings-backup">
              <select className="settings-btn" value={backup || backups[0]} onChange={e => setBackup(e.target.value)} aria-label={S.backupPick}>
                {backups.map(b => <option key={b} value={b}>{backupLabel(b)}</option>)}
              </select>
              <button type="button" className="settings-btn" onClick={handleRestore}>{S.backupRestore}</button>
            </div>}
          />
          <Row
            title={S.clearAll}
            desc={S.clearAllDesc}
            control={<button type="button" className="settings-danger-btn" onClick={handleClear}>{S.clear}</button>}
          />
        </Group>
      )}

      <div className="settings-footer">
        <div>MARS {__APP_VERSION__}</div>
        <div>{S.disclaimer}</div>
      </div>
    </div>
  )
}
