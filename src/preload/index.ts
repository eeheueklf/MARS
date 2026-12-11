import { contextBridge, ipcRenderer } from 'electron'
import type { Settings, SettingsPatch } from '../shared/settings'
import type { LiveActivity } from '../shared/claude'

// 설정은 켤 때 한 번, 기다리지 않고 받는다 — 첫 화면부터 테마·색·한 주 시작이 맞게 그려진다
const settings = ipcRenderer.sendSync('settings:get') as Settings

contextBridge.exposeInMainWorld('api', {
  loadTodos:     () => ipcRenderer.invoke('todos:load'),
  saveTodos:     (data: unknown[]) => ipcRenderer.invoke('todos:save', data),
  loadNotes:     () => ipcRenderer.invoke('notes:load'),
  saveNotes:     (data: unknown[]) => ipcRenderer.invoke('notes:save', data),
  loadJournals:  () => ipcRenderer.invoke('journals:load'),
  saveJournals:  (data: unknown[]) => ipcRenderer.invoke('journals:save', data),
  loadPlanner:   () => ipcRenderer.invoke('planner:load'),
  savePlanner:   (data: unknown) => ipcRenderer.invoke('planner:save', data),
  loadWiki:      () => ipcRenderer.invoke('wiki:load'),
  saveWiki:      (data: unknown[]) => ipcRenderer.invoke('wiki:save', data),
  settings,
  setSettings: (patch: SettingsPatch): Promise<void> => ipcRenderer.invoke('settings:set', patch),
  onSettingsChanged: (cb: (next: Settings) => void) => {
    const handler = (_: unknown, next: Settings) => cb(next)
    ipcRenderer.on('settings:changed', handler)
    return () => ipcRenderer.removeListener('settings:changed', handler)
  },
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
  loadClaudeUsage: () => ipcRenderer.invoke('claudeUsage:load'),
  loadClaudeHealth: () => ipcRenderer.invoke('claudeUsage:health'),
  loadActivityProposals: () => ipcRenderer.invoke('activity:load'),
  resolveActivityProposal: (id: string, action: 'accepted' | 'dismissed') => ipcRenderer.invoke('activity:resolve', id, action),
  getLiveActivity: () => ipcRenderer.invoke('activity:live'),
  onLiveActivity: (cb: (live: LiveActivity | null) => void) => {
    const handler = (_: unknown, live: LiveActivity | null) => cb(live)
    ipcRenderer.on('activity:live', handler)
    return () => ipcRenderer.removeListener('activity:live', handler)
  },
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
