import React from 'react'
import ReactDOM from 'react-dom/client'
import { CalendarApp } from './calendar/CalendarApp'
import './theme.css'                // 색 (가장 먼저)
import './App.css'                  // 사이드바의 할 일·메모·일기·설정 화면 스타일
import './calendar/CalendarApp.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <CalendarApp />
  </React.StrictMode>
)
