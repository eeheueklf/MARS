import { useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { WikiNode } from '../types/wiki'
import type { useWiki } from '../hooks/useWiki'
import type { Deleted } from '../hooks/useUndo'

const EXPANDED_KEY = 'wiki-expanded'

function loadExpanded(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(EXPANDED_KEY) ?? '[]')) } catch { return new Set() }
}

type Creating = { parentId: string; type: WikiNode['type'] } | null

// 폴더는 경로를 적은 작은 제목으로, 글은 그 아래 이름만 — 들여쓰지 않으므로 한 폴더 안에서 글을 폴더보다 먼저 둔다.
// 글은 달력 위에 연다 (calendar/NotePage.tsx)
export function WikiView({ wiki, openId, onOpen, onDeleted }: {
  wiki: ReturnType<typeof useWiki>
  openId: string | null           // 열어 둔 글
  onOpen: (id: string) => void
  onDeleted: (deleted: Deleted | null) => void
}) {
  const { nodes, createFolder, createDoc, renameNode, removeNode } = wiki
  const [expanded, setExpanded] = useState<Set<string>>(loadExpanded)
  const [creating, setCreating] = useState<Creating>(null)
  const [newTitle, setNewTitle] = useState('')
  const [input, setInput] = useState('')
  const [addingFolder, setAddingFolder] = useState(false)  // 아래 칸에서 글 대신 폴더를 만든다
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameTitle, setRenameTitle] = useState('')
  // Enter와 onBlur가 동시에 submit을 호출해 중복 실행되는 것 방지
  const createLock = useRef(false)
  const renameLock = useRef(false)

  const setExpandedSaved = (next: Set<string>) => {
    setExpanded(next)
    try { localStorage.setItem(EXPANDED_KEY, JSON.stringify([...next])) } catch { /* 못 저장해도 동작엔 지장 없음 */ }
  }

  const toggle = (id: string, open?: boolean) => {
    const next = new Set(expanded)
    if (open ?? !next.has(id)) next.add(id)
    else next.delete(id)
    setExpandedSaved(next)
  }

  const childrenOf = (parentId: string | null) => nodes
    .filter(n => n.parentId === parentId)
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'doc' ? -1 : 1
      return a.order - b.order || a.title.localeCompare(b.title)
    })

  const startCreate = (parentId: string, type: WikiNode['type']) => {
    createLock.current = false
    toggle(parentId, true)
    setCreating({ parentId, type })
    setNewTitle('')
  }

  const create = (parentId: string | null, type: WikiNode['type'], title: string) => {
    if (type === 'folder') toggle(createFolder(parentId, title).id, true)
    else onOpen(createDoc(parentId, title).id)
  }

  const submitCreate = () => {
    if (createLock.current || !creating) return
    createLock.current = true
    const title = newTitle.trim()
    if (title) create(creating.parentId, creating.type, title)
    setCreating(null)
    setNewTitle('')
  }

  const handleAdd = () => {
    const title = input.trim()
    if (!title) return
    create(null, addingFolder ? 'folder' : 'doc', title)
    setInput('')
    setAddingFolder(false)
  }

  const submitRename = () => {
    if (renameLock.current) return
    renameLock.current = true
    if (renamingId) {
      const title = renameTitle.trim()
      if (title) renameNode(renamingId, title)
    }
    setRenamingId(null)
    setRenameTitle('')
  }

  const createRow = (parentId: string, type: WikiNode['type']) =>
    creating?.parentId === parentId && creating.type === type && (
      <li key={`creating:${parentId}`} className="wiki-row wiki-row-editing">
        <input
          autoFocus
          className="cal-items-input cal-items-new"
          value={newTitle}
          placeholder={type === 'folder' ? L.wiki.addFolder : L.wiki.addDoc}
          aria-label={type === 'folder' ? L.wiki.newFolderHere : L.wiki.newDocHere}
          onChange={e => setNewTitle(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') submitCreate()
            if (e.key === 'Escape') { createLock.current = true; setCreating(null); setNewTitle('') }
          }}
          onBlur={submitCreate}
        />
      </li>
    )

  const renderNode = (node: WikiNode, path: string[]): React.ReactNode[] => {
    const isFolder = node.type === 'folder'
    const isOpen = isFolder && expanded.has(node.id)
    const row = renamingId === node.id ? (
      <li key={node.id} className={`wiki-row wiki-row-editing${isFolder ? ' wiki-folder' : ''}`}>
        <input
          autoFocus
          className="cal-items-input cal-items-new"
          value={renameTitle}
          onChange={e => setRenameTitle(e.target.value)}
          aria-label={L.wiki.rename}
          onKeyDown={e => {
            if (e.key === 'Enter') submitRename()
            if (e.key === 'Escape') { renameLock.current = true; setRenamingId(null); setRenameTitle('') }
          }}
          onBlur={submitRename}
        />
      </li>
    ) : (
      <li key={node.id} className={`wiki-row${isFolder ? ' wiki-folder' : ''}${node.id === openId ? ' open' : ''}`}>
        <button
          className="wiki-row-main"
          onClick={() => isFolder ? toggle(node.id) : onOpen(node.id)}
          aria-expanded={isFolder ? isOpen : undefined}
          title={isFolder ? [...path, node.title].join(' / ') : undefined}
        >
          {path.length > 0 && isFolder && <><span className="wiki-folder-path">{path.join(' / ')}</span><span className="wiki-folder-slash">/</span></>}
          <span className="wiki-row-title">{node.title}</span>
          {isFolder && <Icon name={isOpen ? 'down' : 'right'} size={12} />}
        </button>
        <span className="wiki-row-actions">
          {isFolder && (
            <>
              <button className="wiki-row-btn" title={L.wiki.newDocHere} aria-label={L.wiki.newDocHere} onClick={() => startCreate(node.id, 'doc')}><Icon name="plus" size={14} /></button>
              <button className="wiki-row-btn" title={L.wiki.newFolderHere} aria-label={L.wiki.newFolderHere} onClick={() => startCreate(node.id, 'folder')}><Icon name="folder" size={14} /></button>
            </>
          )}
          <button
            className="wiki-row-btn"
            title={L.wiki.rename}
            aria-label={L.wiki.rename}
            onClick={() => { renameLock.current = false; setRenamingId(node.id); setRenameTitle(node.title) }}
          ><Icon name="pencil" size={14} /></button>
          <button className="wiki-row-btn wiki-row-del" title={L.common.delete} aria-label={L.common.delete} onClick={() => onDeleted(removeNode(node.id))}><Icon name="close" size={14} /></button>
        </span>
      </li>
    )
    if (!isOpen) return [row]
    const inner = childrenOf(node.id)
    const innerPath = [...path, node.title]
    return [
      row,
      ...inner.filter(n => n.type === 'doc').flatMap(n => renderNode(n, innerPath)),
      createRow(node.id, 'doc'),
      ...inner.filter(n => n.type === 'folder').flatMap(n => renderNode(n, innerPath)),
      createRow(node.id, 'folder'),
      inner.length === 0 && creating?.parentId !== node.id && <li key={node.id + ':empty'} className="wiki-row-empty">{L.wiki.emptyFolder}</li>,
    ]
  }

  const roots = childrenOf(null)

  return (
    <div className="wiki-view">
      <ul className="wiki-list">
        {roots.flatMap(n => renderNode(n, []))}
        {roots.length === 0 && (
          <li className="wiki-empty">{L.wiki.empty}<div className="empty-hint">{L.wiki.emptyHint}</div></li>
        )}
      </ul>

      <div className="side-add-row">
        <div className="todo-add">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleAdd() }}
            placeholder={addingFolder ? L.wiki.addFolder : L.wiki.addDoc}
          />
          <button
            className={`todo-add-repeat${addingFolder ? ' active' : ''}`}
            onClick={() => setAddingFolder(!addingFolder)}
            aria-pressed={addingFolder}
            title={L.wiki.newFolder}
            aria-label={L.wiki.newFolder}
          ><Icon name="folder" size={14} /></button>
          {input.trim() && <button className="todo-add-btn" onClick={handleAdd} title={L.common.add} aria-label={L.common.add}><Icon name="plus" /></button>}
        </div>
      </div>
    </div>
  )
}
