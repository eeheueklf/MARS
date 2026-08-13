import { useState } from 'react'
import { Mode } from '../types/todo'

export function useWindowMode() {
  const [mode, setMode] = useState<Mode>('full')

  const switchMode = (next: Mode) => {
    setMode(next)
    window.api.setWindowMode(next)
  }

  return { mode, switchMode }
}
