import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  loadTodos:     () => ipcRenderer.invoke('todos:load'),
  saveTodos:     (data: unknown[]) => ipcRenderer.invoke('todos:save', data),
  setWindowMode: (mode: 'badge' | 'full') => ipcRenderer.invoke('window:set-mode', mode),
  closeWindow:   () => ipcRenderer.invoke('window:close'),
  loadNotes:     () => ipcRenderer.invoke('notes:load'),
  saveNotes:     (data: unknown[]) => ipcRenderer.invoke('notes:save', data),
  loadSettings:  () => ipcRenderer.invoke('settings:load'),
  saveSettings:  (data: unknown) => ipcRenderer.invoke('settings:save', data),
  loadInbox:     () => ipcRenderer.invoke('inbox:load'),
  saveInbox:     (data: unknown[]) => ipcRenderer.invoke('inbox:save', data),
  loadJournals:  () => ipcRenderer.invoke('journals:load'),
  saveJournals:  (data: unknown[]) => ipcRenderer.invoke('journals:save', data),
  loadPlanner:   () => ipcRenderer.invoke('planner:load'),
  savePlanner:   (data: unknown) => ipcRenderer.invoke('planner:save', data),
  onUpdateAvailable: (cb: () => void) => ipcRenderer.on('update:available', cb),
  onUpdateDownloaded: (cb: () => void) => ipcRenderer.on('update:downloaded', cb),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  clearAllData: () => ipcRenderer.invoke('data:clear-all'),
})
