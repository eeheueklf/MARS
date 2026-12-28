import React from 'react'
import ReactDOM from 'react-dom/client'
import { CalendarApp } from './calendar/CalendarApp'
import { beforeUnload, flushEditors } from './utils/editorSave'
import { applyPalette } from './hooks/usePalette'
import { getSettings } from './hooks/useSettings'
import './fonts.css'
import './theme.css'                // 색 (가장 먼저)
import './App.css'                  // 사이드바의 할 일·메모·일기·설정 화면 스타일
import './calendar/CalendarApp.css'
import './calendar/Roadmap.css'

// 색 — 설정에서 바꾼 색이 있으면 그 색으로, 없으면 기본 색으로 채운다
applyPalette(getSettings().colors)
window.addEventListener('beforeunload', beforeUnload)
window.api.onPrepareLeave(flushEditors)

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <CalendarApp />
  </React.StrictMode>
)
