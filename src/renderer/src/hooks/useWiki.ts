import { useRecords } from './useRecords'
import { flushEditors } from '../utils/editorSave'
import type { WikiNode } from '../types/wiki'
import { type Removed, pickRemoved, putBack } from '../utils/restore'
import type { Deleted } from './useUndo'

export function useWiki() {
  const [nodes, save] = useRecords<WikiNode>(window.api.loadWiki, window.api.saveWiki)

  // 같은 부모 안에서 다음 정렬 순서
  const nextOrder = (parentId: string | null) =>
    nodes.filter(n => n.parentId === parentId).reduce((max, n) => Math.max(max, n.order), -1) + 1

  const createNode = (type: WikiNode['type'], parentId: string | null, title: string): WikiNode => {
    const now = new Date().toISOString()
    const node: WikiNode = {
      id: crypto.randomUUID(),
      type,
      parentId,
      title,
      order: nextOrder(parentId),
      ...(type === 'doc' ? { content: '' } : {}),
      createdAt: now,
      updatedAt: now,
    }
    save(all => [...all, node])
    return node
  }

  // 폴더 삭제 시 하위 노드(폴더/문서)를 재귀적으로 모두 수집
  const collectDescendants = (id: string, all: WikiNode[]): Set<string> => {
    const ids = new Set<string>([id])
    let changed = true
    while (changed) {
      changed = false
      for (const n of all) {
        if (n.parentId && ids.has(n.parentId) && !ids.has(n.id)) {
          ids.add(n.id)
          changed = true
        }
      }
    }
    return ids
  }

  return {
    nodes,
    createFolder: (parentId: string | null, title: string) => createNode('folder', parentId, title),
    createDoc: (parentId: string | null, title: string) => createNode('doc', parentId, title),
    renameNode: (id: string, title: string) =>
      save(all => all.map(n => n.id === id ? { ...n, title, updatedAt: new Date().toISOString() } : n)),
    updateContent: (id: string, content: string) =>
      save(all => all.map(n => n.id === id ? { ...n, content, updatedAt: new Date().toISOString() } : n)),
    // 폴더면 안에 든 것까지 지우고, 되돌릴 방법을 돌려준다 (지운 것이 없으면 null)
    removeNode: (id: string): Deleted | null => {
      if (!flushEditors()) return null
      let removed: Removed<WikiNode>[] = []
      save(all => {
        const toRemove = collectDescendants(id, all)
        removed = pickRemoved(all, n => toRemove.has(n.id))
        return all.filter(n => !toRemove.has(n.id))
      })
      const target = removed.find(r => r.item.id === id)
      return target ? { name: target.item.title, restore: () => save(all => putBack(all, removed)) } : null
    },
  }
}
