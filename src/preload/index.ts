import { contextBridge, ipcRenderer } from 'electron'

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
  loadColors:    () => ipcRenderer.invoke('colors:load'),
  saveColors:    (data: Record<string, string>) => ipcRenderer.invoke('colors:save', data),
  onUpdateAvailable: (cb: () => void) => ipcRenderer.on('update:available', cb),
  onUpdateDownloaded: (cb: () => void) => ipcRenderer.on('update:downloaded', cb),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  clearAllData: () => ipcRenderer.invoke('data:clear-all'),
  loadClaudeUsage: () => ipcRenderer.invoke('claudeUsage:load'),
  loadActivityProposals: () => ipcRenderer.invoke('activity:load'),
  resolveActivityProposal: (id: string, action: 'accepted' | 'dismissed') => ipcRenderer.invoke('activity:resolve', id, action),
  getActivityEnabled: (): Promise<boolean> => ipcRenderer.invoke('activity:get-enabled'),
  setActivityEnabled: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('activity:set-enabled', enabled),
  getActivityDays: (): Promise<number> => ipcRenderer.invoke('activity:get-days'),
  setActivityDays: (days: number): Promise<number> => ipcRenderer.invoke('activity:set-days', days),
  getLiveActivity: () => ipcRenderer.invoke('activity:live'),
  onLiveActivity: (cb: (live: unknown) => void) => {
    const handler = (_: unknown, live: unknown) => cb(live)
    ipcRenderer.on('activity:live', handler)
    return () => ipcRenderer.removeListener('activity:live', handler)
  },
  viewFolder: ipcRenderer.sendSync('view:get') as string | null,
  chooseViewFolder: () => ipcRenderer.invoke('view:choose'),
  clearViewFolder: () => ipcRenderer.invoke('view:clear'),
  onDataChanged: (cb: (key: 'activity' | 'records') => void) => {
    const handler = (_: unknown, key: 'activity' | 'records') => cb(key)
    ipcRenderer.on('data:changed', handler)
    return () => ipcRenderer.removeListener('data:changed', handler)
  },
  getTheme: (): Promise<'system' | 'light' | 'dark'> => ipcRenderer.invoke('theme:get'),
  setTheme: (source: 'system' | 'light' | 'dark'): Promise<'system' | 'light' | 'dark'> => ipcRenderer.invoke('theme:set', source),
  getAutoLaunch: (): Promise<boolean> => ipcRenderer.invoke('app:get-auto-launch'),
  setAutoLaunch: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('app:set-auto-launch', enabled),
})
