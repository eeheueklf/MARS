import { useState, useEffect } from 'react'
import { Note } from '../types/note'
import { queuePush, pullData, mergeById } from '../lib/firestoreSync'
import { auth } from '../lib/firebase'

export function useNotes() {
  const [notes, setNotes] = useState<Note[]>([])

  useEffect(() => {
    window.api.loadNotes().then(async (local) => {
      const data = await pullData('notes', local as Note[], mergeById)
      setNotes(data)
      if (auth.currentUser) window.api.saveNotes(data)
    })
  }, [])

  const save = (next: Note[]) => {
    setNotes(next)
    window.api.saveNotes(next)
    queuePush('notes', next)
  }

  return {
    notes,
    addNote: (note: Note) => save([note, ...notes]),
    updateNote: (updated: Note) => save(notes.map(n => n.id === updated.id ? updated : n)),
    removeNote: (id: string) => save(notes.filter(n => n.id !== id)),
    togglePin: (id: string) => save(notes.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n)),
    archiveNote: (id: string) => save(notes.map(n => n.id === id ? { ...n, archived: true } : n)),
  }
}
