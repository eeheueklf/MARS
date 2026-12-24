import { useEffect, useRef } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { SettingsView } from '../components/SettingsView'

// 본문 자리에 여는 설정 — 달력을 잠시 대신한다. ×, Esc, 톱니 버튼으로 닫는다
export function SettingsPage({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)
  // 키보드로 열어도 바로 설정에서 이어 가게
  useEffect(() => closeRef.current?.focus(), [])

  return (
    <>
      <header className="cal-top">
        <h1 className="cal-title">{L.tabs.settings}</h1>
        <div className="cal-nav">
          <button ref={closeRef} className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
        </div>
      </header>
      <div className="cal-sheet"><SettingsView /></div>
    </>
  )
}
