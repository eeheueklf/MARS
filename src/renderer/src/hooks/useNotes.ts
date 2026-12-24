import { useRecords } from './useRecords'
import { Note } from '../types/note'
import { type Removed, pickRemoved, putBack } from '../utils/restore'
import type { Deleted } from './useUndo'

export function useNotes() {
  const [notes, save] = useRecords<Note>(window.api.loadNotes, window.api.saveNotes)

  return {
    notes,
    addNote: (note: Note) => save(all => [note, ...all]),
    updateNote: (id: string, content: string) =>
      save(all => all.map(n => n.id === id ? { ...n, content, updatedAt: new Date().toISOString() } : n)),
    // 지우고, 되돌릴 방법을 돌려준다 (지운 것이 없으면 null)
    removeNote: (id: string): Deleted | null => {
      let removed: Removed<Note>[] = []
      save(all => {
        removed = pickRemoved(all, n => n.id === id)
        return all.filter(n => n.id !== id)
      })
      if (!removed.length) return null
      const { content, title } = removed[0].item
      return { name: (content || title || '').trim().split('\n')[0], restore: () => save(all => putBack(all, removed)) }
    },
    togglePin: (id: string) => save(all => all.map(n => n.id === id ? { ...n, pinned: !n.pinned } : n)),
  }
}
