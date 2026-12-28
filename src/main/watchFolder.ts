import fs from 'fs'

// 동기화 도구가 폴더 자체를 바꾸면 이전 폴더의 감시가 조용히 남기도 한다.
export function watchFolder(dir: string, onChange: () => void): () => void {
  let watcher: fs.FSWatcher | undefined
  let identity: string | undefined
  let scheduled: NodeJS.Timeout | undefined
  const changed = () => {
    clearTimeout(scheduled)
    scheduled = setTimeout(onChange, 300)
  }
  const detach = () => {
    const prev = watcher
    watcher = undefined
    prev?.close()
  }
  const connect = () => {
    try {
      const stat = fs.statSync(dir, { bigint: true })
      const id = `${stat.dev}:${stat.ino}:${stat.birthtimeNs}`
      if (watcher && identity === id) return
      detach()
      const current = fs.watch(dir, changed)
      watcher = current
      const lost = () => {
        if (current !== watcher) return
        detach()
        changed()
      }
      current.on('error', lost)
      current.on('close', lost)
      if (identity !== undefined) changed()
      identity = id
    } catch {
      detach()
      // 감시를 지원하지 않는 경로라도 읽기는 계속 시도한다.
      changed()
    }
  }
  connect()
  const check = setInterval(connect, 5000)
  return () => { clearInterval(check); clearTimeout(scheduled); detach() }
}
