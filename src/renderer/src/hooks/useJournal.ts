import { useRecords } from './useRecords'
import { Journal } from '../types/journal'

export function useJournal() {
  const [journals, save] = useRecords<Journal>(window.api.loadJournals, window.api.saveJournals)

  return {
    journals,
    saveJournal: (journal: Journal) => {
      const exists = journals.some(j => j.id === journal.id)
      if (exists) {
        save(journals.map(j => j.id === journal.id ? journal : j))
      } else {
        save([...journals, journal])
      }
    },
  }
}
