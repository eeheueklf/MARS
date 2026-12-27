import { useEffect, useRef } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { SettingsView } from '../components/SettingsView'
import { type RepeatActions, RepeatsView } from '../components/RepeatsView'
import { repeatList } from '../hooks/todoOps'
import type { Todo } from '../types/todo'

export type SettingsTab = 'main' | 'repeats'

interface Props extends RepeatActions {
  tab: SettingsTab
  records: Todo[]
  today: string
  onTab: (tab: SettingsTab) => void
  onClose: () => void
}

// 본문 자리에 여는 설정 — 달력을 잠시 대신한다. ×, Esc, 톱니 버튼으로 닫는다
export function SettingsPage({ tab, records, today, onTab, onClose, ...actions }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const seenRepeats = useRef(false)
  // 키보드로 열어도 바로 설정에서 이어 가게. 반복 관리에서 돌아오면 그 줄이 초점을 받는다
  useEffect(() => {
    if (tab === 'repeats' || !seenRepeats.current) closeRef.current?.focus()
    seenRepeats.current = tab === 'repeats'
  }, [tab])
  const list = repeatList(records, today)

  return (
    <>
      <header className="cal-top">
        <h1 className="cal-title">
          {tab === 'repeats'
            ? <><button className="settings-crumb" onClick={() => onTab('main')}>{L.tabs.settings}</button><Icon name="right" />{L.repeat.manage}</>
            : L.tabs.settings}
        </h1>
        <div className="cal-nav">
          <button ref={closeRef} className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
        </div>
      </header>
      <div className="cal-sheet">
        {tab === 'repeats'
          ? <RepeatsView list={list} today={today} {...actions} />
          : <SettingsView repeats={list.todos.length + list.events.length} backFromRepeats={seenRepeats.current} onRepeats={() => onTab('repeats')} />}
      </div>
    </>
  )
}
