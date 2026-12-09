import { useState, useEffect } from 'react'
import { Note } from '../types/note'

export function useNotes() {
  const [notes, setNotes] = useState<Note[]>([])

  useEffect(() => {
    window.api.loadNotes().then(setNotes)
  }, [])

  const save = (next: Note[]) => {
    setNotes(next)
    window.api.saveNotes(next)
  }

  return {
    notes,
    addNote: (note: Note) => save([note, ...notes]),
    removeNote: (id: string) => save(notes.filter(n => n.id !== id)),
    togglePin: (id: string) => save(notes.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n)),
  }
}
