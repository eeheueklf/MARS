import { useRecords } from './useRecords'
import { Note } from '../types/note'

export function useNotes() {
  const [notes, save] = useRecords<Note>(window.api.loadNotes, window.api.saveNotes)

  return {
    notes,
    addNote: (note: Note) => save(all => [note, ...all]),
    removeNote: (id: string) => save(all => all.filter(n => n.id !== id)),
    togglePin: (id: string) => save(all => all.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n)),
  }
}
