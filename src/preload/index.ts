import { contextBridge, ipcRenderer } from 'electron'

type DataKey = 'todos' | 'notes' | 'settings' | 'inbox' | 'journals' | 'planner' | 'all'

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
  deskcalIsOpen: () => ipcRenderer.invoke('deskcal:is-open'),
  deskcalOpen:   () => ipcRenderer.invoke('deskcal:open'),
  deskcalClose:  () => ipcRenderer.invoke('deskcal:close'),
  deskcalToggle: () => ipcRenderer.invoke('deskcal:toggle'),
  onDataChanged: (cb: (key: DataKey) => void) => {
    const handler = (_: unknown, key: DataKey) => cb(key)
    ipcRenderer.on('data:changed', handler)
    return () => ipcRenderer.removeListener('data:changed', handler)
  },
})
