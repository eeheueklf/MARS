import { app, dialog } from 'electron'
import { join } from 'path'
import { resolveLang, STRINGS } from '../shared/i18n'

const root = join(app.getPath('appData'), 'mars-widget')
app.setPath('userData', root)

// 단일 인스턴스 잠금을 얻은 뒤에만 저장소를 열고 미완료 작업을 복구한다.
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.whenReady().then(async () => {
    try {
      const { start } = await import('./startup')
      start()
    } catch (err) {
      console.error('[startup]', err)
      const L = STRINGS[resolveLang('system', app.getLocale())].main
      dialog.showErrorBox('MARS', `${L.startFailed}\n${join(root, 'data')}`)
      app.quit()
    }
  })
}
