import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  loadTodos:     () => ipcRenderer.invoke('todos:load'),
  saveTodos:     (data: unknown[]) => ipcRenderer.invoke('todos:save', data),
  setWindowMode: (mode: 'badge' | 'full') => ipcRenderer.invoke('window:set-mode', mode),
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
  loadMusic:     () => ipcRenderer.invoke('music:load'),
  saveMusic:     (data: unknown) => ipcRenderer.invoke('music:save', data),
  musicPlay:     (url: string) => ipcRenderer.invoke('music:play', url),
  musicStop:     () => ipcRenderer.invoke('music:stop'),
})
