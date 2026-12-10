import React from 'react'
import ReactDOM from 'react-dom/client'
import { CalendarApp } from './calendar/CalendarApp'
import { applyPalette } from './hooks/usePalette'
import './theme.css'                // 색 (가장 먼저)
import './App.css'                  // 사이드바의 할 일·메모·일기·설정 화면 스타일
import './calendar/CalendarApp.css'

// 색 — 기본 색으로 먼저 채우고, 설정에서 바꾼 색이 있으면 덮어쓴다
applyPalette(null)
window.api.loadColors().then(applyPalette)

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <CalendarApp />
  </React.StrictMode>
)
