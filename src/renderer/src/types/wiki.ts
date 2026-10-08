export type WikiNodeType = 'folder' | 'doc'

export interface WikiNode {
  id: string
  type: WikiNodeType
  parentId: string | null   // null = 최상위
  title: string
  order: number             // 같은 부모 안에서의 정렬 순서
  content?: string          // doc일 때만: 마크다운 본문
  createdAt: string
  updatedAt: string
}
