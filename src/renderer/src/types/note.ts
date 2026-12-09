export interface Note {
  id: string
  title?: string  // 예전 메모에만 있다
  content: string
  createdAt: string
  updatedAt: string
  pinned: boolean
  archived?: boolean
}
