import { useState, useEffect } from 'react'
import { Journal } from '../types/journal'
import { todayStr } from '../utils/date'

export function useJournal() {
  const [journals, setJournals] = useState<Journal[]>([])

  useEffect(() => {
    window.api.loadJournals().then(setJournals)
  }, [])

  const save = (next: Journal[]) => {
    setJournals(next)
    window.api.saveJournals(next)
  }

  const todayJournal = journals.find(j => j.date === todayStr()) ?? null

  return {
    journals,
    todayJournal,
    getByDate: (date: string) => journals.find(j => j.date === date) ?? null,
    saveJournal: (journal: Journal) => {
      const exists = journals.some(j => j.id === journal.id)
      if (exists) {
        save(journals.map(j => j.id === journal.id ? journal : j))
      } else {
        save([...journals, journal])
      }
    },
    removeJournal: (id: string) => save(journals.filter(j => j.id !== id)),
  }
}
