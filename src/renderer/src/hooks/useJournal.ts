import { useState, useEffect } from 'react'
import { Journal } from '../types/journal'

export function useJournal() {
  const [journals, setJournals] = useState<Journal[]>([])

  useEffect(() => {
    window.api.loadJournals().then(setJournals)
  }, [])

  const save = (next: Journal[]) => {
    setJournals(next)
    window.api.saveJournals(next)
  }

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
