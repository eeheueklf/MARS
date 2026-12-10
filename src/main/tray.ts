import { app, Menu, Tray } from 'electron'
import { join } from 'path'

// GC 로 아이콘이 사라지지 않도록 모듈에 붙잡아 둔다
let tray: Tray | null = null
let tooltip = 'MARS'

// 트레이 아이콘에 마우스를 올렸을 때 뜨는 글 (지금 작업 중 표시)
export function setTrayTooltip(text: string): void {
  tooltip = text
  tray?.setToolTip(text)
}

// 창을 닫으면(×) 트레이로 숨는다. 아이콘 클릭 = 다시 열기, 앱 종료는 메뉴의 '종료'
export function createTray(showWindow: () => void): void {
  if (tray) return
  tray = new Tray(join(__dirname, '../../resources/icon.ico'))
  tray.setToolTip(tooltip)
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '열기', click: showWindow },
    { type: 'separator' },
    { label: '종료', click: () => app.quit() },
  ]))
  tray.on('click', showWindow)
}
