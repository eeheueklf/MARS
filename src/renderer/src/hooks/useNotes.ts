import { useRecords } from './useRecords'
import { Note } from '../types/note'

export function useNotes() {
  const [notes, save] = useRecords<Note>(window.api.loadNotes, window.api.saveNotes)

  return {
    notes,
    addNote: (note: Note) => save([note, ...notes]),
    removeNote: (id: string) => save(notes.filter(n => n.id !== id)),
    togglePin: (id: string) => save(notes.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n)),
  }
}
