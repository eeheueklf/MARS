import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  loadTodos:     () => ipcRenderer.invoke('todos:load'),
  saveTodos:     (data: unknown[]) => ipcRenderer.invoke('todos:save', data),
  loadNotes:     () => ipcRenderer.invoke('notes:load'),
  saveNotes:     (data: unknown[]) => ipcRenderer.invoke('notes:save', data),
  loadJournals:  () => ipcRenderer.invoke('journals:load'),
  saveJournals:  (data: unknown[]) => ipcRenderer.invoke('journals:save', data),
  loadWiki:      () => ipcRenderer.invoke('wiki:load'),
  saveWiki:      (data: unknown[]) => ipcRenderer.invoke('wiki:save', data),
  onUpdateAvailable: (cb: () => void) => ipcRenderer.on('update:available', cb),
  onUpdateDownloaded: (cb: () => void) => ipcRenderer.on('update:downloaded', cb),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  clearAllData: () => ipcRenderer.invoke('data:clear-all'),
  loadClaudeUsage: () => ipcRenderer.invoke('claudeUsage:load'),
  getAutoLaunch: (): Promise<boolean> => ipcRenderer.invoke('app:get-auto-launch'),
  setAutoLaunch: (enabled: boolean): Promise<boolean> => ipcRenderer.invoke('app:set-auto-launch', enabled),
})
