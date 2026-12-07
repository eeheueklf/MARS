import { useState, useEffect } from 'react'
import { WikiNode } from '../types/wiki'
import { queuePush, pullData, mergeById } from '../lib/firestoreSync'
import { auth } from '../lib/firebase'

export function useWiki() {
  const [nodes, setNodes] = useState<WikiNode[]>([])

  const load = () =>
    window.api.loadWiki().then(async (local) => {
      const data = await pullData('wiki', local as WikiNode[], mergeById)
      setNodes(data)
      if (auth.currentUser) window.api.saveWiki(data)
    })

  useEffect(() => {
    load()
    const off = window.api.onDataChanged((key) => {
      if (key === 'wiki' || key === 'all') load()
    })
    return off
  }, [])

  const save = (next: WikiNode[]) => {
    setNodes(next)
    window.api.saveWiki(next)
    queuePush('wiki', next)
  }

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
    save([...nodes, node])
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
      save(nodes.map(n => n.id === id ? { ...n, title, updatedAt: new Date().toISOString() } : n)),
    updateContent: (id: string, content: string) =>
      save(nodes.map(n => n.id === id ? { ...n, content, updatedAt: new Date().toISOString() } : n)),
    removeNode: (id: string) => {
      const toRemove = collectDescendants(id, nodes)
      save(nodes.filter(n => !toRemove.has(n.id)))
    },
    moveNode: (id: string, parentId: string | null) =>
      save(nodes.map(n => n.id === id
        ? { ...n, parentId, order: nextOrder(parentId), updatedAt: new Date().toISOString() }
        : n)),
  }
}
