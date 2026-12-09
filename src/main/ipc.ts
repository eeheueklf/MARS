import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { storage } from './storage'
import { mergeUsage, scanClaudeUsage, UsageByDay } from './claudeUsage'

export function registerStorageIpc(): void {
  const handlers: Array<[string, (data: any) => unknown]> = [
    ['todos:load',    () => storage.loadTodos()],
    ['todos:save',    (data) => storage.saveTodos(data)],
    ['notes:load',    () => storage.loadNotes()],
    ['notes:save',    (data) => storage.saveNotes(data)],
    ['journals:load', () => storage.loadJournals()],
    ['journals:save', (data) => storage.saveJournals(data)],
    ['wiki:load',     () => storage.loadWiki()],
    ['wiki:save',     (data) => storage.saveWiki(data)],
  ]
  for (const [channel, fn] of handlers) {
    ipcMain.handle(channel, (_, data) => fn(data))
  }
}

export function registerAutoLaunchIpc(): void {
  ipcMain.handle('app:get-auto-launch', () => app.getLoginItemSettings().openAtLogin)
  ipcMain.handle('app:set-auto-launch', (_, enabled: boolean) => {
    app.setLoginItemSettings({ openAtLogin: !!enabled })
    return app.getLoginItemSettings().openAtLogin
  })
}

export function registerDataIpc(): void {
  ipcMain.handle('data:clear-all', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? undefined
    const { response } = await dialog.showMessageBox(win!, {
      type: 'warning',
      buttons: ['취소', '초기화'],
      defaultId: 0,
      cancelId: 0,
      title: '기록 초기화',
      message: '모든 로컬 기록을 삭제할까요?',
      detail: '일정·할 일, 메모, 노트, 일기가 모두 삭제됩니다. 이 작업은 되돌릴 수 없어요.\n(창 위치와 설정은 유지됩니다.)',
    })
    if (response !== 1) return false
    storage.clearAllRecords()
    return true
  })
}

// Claude Code 토큰 사용량 — 대화 기록을 읽어 쌓아 둔 기록에 합치고 돌려준다. 읽는 중에 또 부르면 같은 결과를 기다린다.
export function registerClaudeUsageIpc(): void {
  let scanning: Promise<UsageByDay> | null = null
  ipcMain.handle('claudeUsage:load', () => {
    const stored = storage.loadClaudeUsage()
    scanning ??= scanClaudeUsage(stored)
      .then(fresh => {
        const merged = mergeUsage(stored, fresh)
        storage.saveClaudeUsage(merged)
        return merged
      })
      .finally(() => { scanning = null })
    return scanning
  })
}
