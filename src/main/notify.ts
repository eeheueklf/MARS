import { Notification } from 'electron'
import { join } from 'path'
import { getSettings, storage, viewFolder } from './storage'
import { strings } from './settings'
import { localDay } from './claudeActivity'
import { dueReminders } from './reminders'

const REMIND_CHECK_MS = 30_000

// 떠 있는 알림 — 붙잡아 두지 않으면 GC 가 치워 눌러도 반응이 없다
const showing = new Set<Notification>()

type Options = { title: string; body: string; onClick: () => void; action?: { text: string; run: () => void } }

// Windows 알림 하나 — 누르면 onClick, 버튼(action)이 있으면 그 버튼은 action.run
export function notify({ title, body, onClick, action }: Options): void {
  if (!Notification.isSupported()) return
  const n = new Notification({
    title,
    body,
    icon: join(__dirname, '../../resources/icon.ico'),
    actions: action ? [{ type: 'button', text: action.text }] : [],
  })
  const drop = () => { showing.delete(n) }
  showing.add(n)
  // 알림 센터에 남은 것도 누를 수 있으니 닫혀도 바로 놓지 않는다 — 오래된 것부터 놓는다
  if (showing.size > 20) showing.delete(showing.values().next().value!)
  n.on('click', () => { drop(); onClick() })
  n.on('action', () => { drop(); action?.run() })
  n.on('failed', (_, error) => { drop(); console.error('[notify] failed', error) })
  n.show()
}

// 일정 시작 전 알림 — 창이 트레이에 숨어 있어도 울린다. 다른 PC 의 기록을 보는 중이면 울리지 않는다 (그 PC 가 울린다)
export function startReminders(open: (id: string) => void): void {
  if (viewFolder) return
  // 켰을 때 이미 알릴 시각이 지났지만 아직 시작하지 않은 일정도 한 번 알린다
  let last = Date.now() - getSettings().remindMinutes * 60_000
  const check = () => {
    const now = Date.now()
    const from = last
    last = now
    const before = getSettings().remindMinutes
    if (!before) return
    let todos: unknown[]
    try { todos = storage.loadTodos() } catch { last = from; return }  // 잠깐 못 읽었다 — 다음에 다시 본다
    const L = strings()
    for (const r of dueReminders(todos, before, from, now, localDay(now))) {
      notify({
        title: r.title || L.common.newEvent,
        body: L.main.remindBody(r.minutesLeft, r.end ? `${r.start}–${r.end}` : r.start),
        onClick: () => open(r.id),
      })
    }
  }
  check()
  setInterval(check, REMIND_CHECK_MS)
}
