export interface Journal {
  id: string
  date: string
  content: string
  mood?: 'great' | 'good' | 'okay' | 'bad'
  createdAt: string
  updatedAt: string
}
