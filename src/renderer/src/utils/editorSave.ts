// 일기·노트의 입력 지연 시간 안에 화면을 떠나면 저장 예약을 먼저 실행한다.
const pending = new Set<() => boolean>()

export function editorBuffer() {
  let timer: ReturnType<typeof setTimeout> | undefined
  let write: (() => boolean) | undefined
  const flush = () => {
    clearTimeout(timer)
    if (write && !write()) return false
    pending.delete(flush)
    write = undefined
    return true
  }
  return {
    schedule(save: () => boolean, delay: number, onSaved: () => void) {
      clearTimeout(timer)
      write = save
      pending.add(flush)
      timer = setTimeout(() => {
        if (flush() && window.api.flushRecords()) onSaved()
      }, delay)
    },
    flush,
  }
}

// 종료·새로고침·업데이트 직전에는 메인 프로세스가 디스크 반영을 확인할 때까지 기다린다.
export function flushEditors(): boolean {
  let ok = true
  for (const flush of pending) if (!flush()) ok = false
  return window.api.flushRecords() && ok
}

export function beforeUnload(event: BeforeUnloadEvent): void {
  if (!flushEditors()) {
    event.preventDefault()
    event.returnValue = false
  }
}
