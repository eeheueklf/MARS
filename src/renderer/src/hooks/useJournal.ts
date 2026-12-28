import { useRecords } from './useRecords'
import { Journal } from '../types/journal'

export function useJournal() {
  const [journals, save, journalsReady] = useRecords<Journal>(window.api.loadJournals, window.api.saveJournals)

  return {
    journals,
    journalsReady,
    saveJournal: (journal: Journal) =>
      save(all => all.some(j => j.id === journal.id)
        ? all.map(j => j.id === journal.id ? journal : j)
        : [...all, journal]),
  }
}
