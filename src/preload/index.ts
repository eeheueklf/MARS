import { contextBridge, ipcRenderer } from 'electron'
import type { Settings, SettingsPatch } from '../shared/settings'
import type { ActivityProposal, GithubStatus, LiveActivity } from '../shared/claude'

// 설정은 켤 때 한 번, 기다리지 않고 받는다 — 첫 화면부터 테마·색·한 주 시작이 맞게 그려진다
const settings = ipcRenderer.sendSync('settings:get') as Settings

// 메인이 보내는 것을 받는다 — 그만 받는 함수를 돌려준다
const listen = <T>(channel: string) => (cb: (payload: T) => void) => {
  const handler = (_: unknown, payload: T) => cb(payload)
  ipcRenderer.on(channel, handler)
  return () => { ipcRenderer.removeListener(channel, handler) }
}

contextBridge.exposeInMainWorld('api', {
  loadTodos:     () => ipcRenderer.invoke('todos:load'),
  saveTodos:     (data: unknown[]) => ipcRenderer.invoke('todos:save', data),
  loadNotes:     () => ipcRenderer.invoke('notes:load'),
  saveNotes:     (data: unknown[]) => ipcRenderer.invoke('notes:save', data),
  loadJournals:  () => ipcRenderer.invoke('journals:load'),
  saveJournals:  (data: unknown[]) => ipcRenderer.invoke('journals:save', data),
  loadWiki:      () => ipcRenderer.invoke('wiki:load'),
  saveWiki:      (data: unknown[]) => ipcRenderer.invoke('wiki:save', data),
  loadRoadmap:   () => ipcRenderer.invoke('roadmap:load'),
  saveRoadmap:   (data: unknown[]) => ipcRenderer.invoke('roadmap:save', data),
  loadBoard:     () => ipcRenderer.invoke('board:load'),
  saveBoard:     (data: unknown[]) => ipcRenderer.invoke('board:save', data),
  loadPhoto:     (name: string): Promise<string | null> => ipcRenderer.invoke('photo:load', name),
  addPhotos:     (items: unknown[], photos: unknown[]): boolean => ipcRenderer.sendSync('photo:add', items, photos),
  settings,
  setSettings: (patch: SettingsPatch): Promise<void> => ipcRenderer.invoke('settings:set', patch),
  onUpdateAvailable: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('update:available', handler)
    return () => ipcRenderer.removeListener('update:available', handler)
  },
  onUpdateDownloaded: (cb: () => void) => {
    const handler = () => cb()
    ipcRenderer.on('update:downloaded', handler)
    return () => ipcRenderer.removeListener('update:downloaded', handler)
  },
  installUpdate: () => ipcRenderer.invoke('update:install'),
  clearAllData: () => ipcRenderer.invoke('data:clear-all'),
  listBackups: (): Promise<string[]> => ipcRenderer.invoke('backup:list'),
  restoreBackup: (name: string): Promise<boolean> => ipcRenderer.invoke('backup:restore', name),
  openDataFolder: () => ipcRenderer.invoke('data:open-folder'),
  loadClaudeUsage: () => ipcRenderer.invoke('claudeUsage:load'),
  loadClaudeHealth: () => ipcRenderer.invoke('claudeUsage:health'),
  loadGithubStatus: (): Promise<GithubStatus> => ipcRenderer.invoke('github:status'),
  loadActivityProposals: () => ipcRenderer.invoke('activity:load'),
  acceptActivityProposal: (id: string, block: unknown) => ipcRenderer.sendSync('activity:accept', id, block),
  dismissActivityProposal: (id: string) => ipcRenderer.invoke('activity:dismiss', id),
  flushRecords: () => ipcRenderer.sendSync('data:flush'),
  onPrepareLeave: (flush: () => boolean) => {
    ipcRenderer.on('app:prepare-leave', () => {
      let saved = false
      try { saved = flush() } finally { ipcRenderer.send('app:prepared', saved) }
    })
    ipcRenderer.send('app:editor-ready')
  },
  getLiveActivity: () => ipcRenderer.invoke('activity:live'),
  onLiveActivity: (cb: (live: LiveActivity | null) => void) => {
    const handler = (_: unknown, live: LiveActivity | null) => cb(live)
    ipcRenderer.on('activity:live', handler)
    return () => ipcRenderer.removeListener('activity:live', handler)
  },
  // 기록이 디스크에 써지지 않고 있나
  isSaveFailing: (): Promise<boolean> => ipcRenderer.invoke('data:save-failing'),
  onSaveFailing: listen<boolean>('data:save-failing'),
  onGithubStatus: listen<GithubStatus>('github:status'),
  // 알림을 눌렀을 때
  onOpenItem: listen<string>('open:item'),
  onOpenProposal: listen<ActivityProposal>('open:proposal'),
  onAcceptProposal: listen<ActivityProposal>('proposal:accept'),
  viewFolder: settings.viewFolder,
  chooseViewFolder: () => ipcRenderer.invoke('view:choose'),
  clearViewFolder: () => ipcRenderer.invoke('view:clear'),
  onDataChanged: (cb: (key: 'activity' | 'records') => void) => {
    const handler = (_: unknown, key: 'activity' | 'records') => cb(key)
    ipcRenderer.on('data:changed', handler)
    return () => ipcRenderer.removeListener('data:changed', handler)
  },
  getAutoLaunch: (): Promise<boolean> => ipcRenderer.invoke('app:get-auto-launch'),
  setAutoLaunch: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('app:set-auto-launch', enabled),
})
