import { useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { WikiNode } from '../types/wiki'
import type { useWiki } from '../hooks/useWiki'
import type { Deleted } from '../hooks/useUndo'

// 얇은 선 아이콘 (이모지 대신)
function NodeIcon({ type }: { type: WikiNode['type'] }) {
  return (
    <svg className="wiki-item-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      {type === 'folder' ? (
        <path d="M2 4.5c0-.6.4-1 1-1h3.2l1.3 1.5H13c.6 0 1 .4 1 1v5.5c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1z" />
      ) : (
        <>
          <path d="M4 2h5.5L12.5 5v8.5c0 .3-.2.5-.5.5H4c-.3 0-.5-.2-.5-.5v-11c0-.3.2-.5.5-.5z" />
          <path d="M9.5 2v3h3M5.5 8h5M5.5 10.5h3.5" />
        </>
      )}
    </svg>
  )
}

const EXPANDED_KEY = 'wiki-expanded'

function loadExpanded(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(EXPANDED_KEY) ?? '[]')) } catch { return new Set() }
}

type Creating = { parentId: string | null; type: WikiNode['type'] } | null

// 트리 — 폴더는 목록 안에서 펼치고 접고, 글은 본문 자리에 넓게 연다 (calendar/NotePage.tsx)
export function WikiView({ wiki, openId, onOpen, onDeleted }: {
  wiki: ReturnType<typeof useWiki>
  openId: string | null           // 본문에 열어 둔 글
  onOpen: (id: string) => void
  onDeleted: (deleted: Deleted | null) => void
}) {
  const { nodes, createFolder, createDoc, renameNode, removeNode } = wiki
  const [expanded, setExpanded] = useState<Set<string>>(loadExpanded)
  const [creating, setCreating] = useState<Creating>(null)
  const [newTitle, setNewTitle] = useState('')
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
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
      return a.order - b.order || a.title.localeCompare(b.title)
    })

  const startCreate = (parentId: string | null, type: WikiNode['type']) => {
    createLock.current = false
    if (parentId) toggle(parentId, true)
    setCreating({ parentId, type })
    setNewTitle('')
  }

  const submitCreate = () => {
    if (createLock.current || !creating) return
    createLock.current = true
    const title = newTitle.trim()
    if (title) {
      if (creating.type === 'folder') {
        const folder = createFolder(creating.parentId, title)
        toggle(folder.id, true)
      } else {
        const doc = createDoc(creating.parentId, title)
        onOpen(doc.id)
      }
    }
    setCreating(null)
    setNewTitle('')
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

  const indent = (depth: number) => ({ paddingLeft: 4 + depth * 14 })

  const createRow = (parentId: string | null, depth: number) =>
    creating && creating.parentId === parentId && (
      <li key={`creating:${parentId}`} className="wiki-row wiki-row-editing" style={indent(depth)}>
        <span className="wiki-chevron-space" />
        <NodeIcon type={creating.type} />
        <input
          autoFocus
          className="wiki-create-input"
          value={newTitle}
          placeholder={creating.type === 'folder' ? L.wiki.folderNamePlaceholder : L.wiki.docTitlePlaceholder}
          onChange={e => setNewTitle(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') submitCreate()
            if (e.key === 'Escape') { createLock.current = true; setCreating(null); setNewTitle('') }
          }}
          onBlur={submitCreate}
        />
      </li>
    )

  const renderLevel = (parentId: string | null, depth: number): React.ReactNode[] =>
    childrenOf(parentId).flatMap<React.ReactNode>(node => {
      const isFolder = node.type === 'folder'
      const isOpen = isFolder && expanded.has(node.id)
      const row = renamingId === node.id ? (
        <li key={node.id} className="wiki-row wiki-row-editing" style={indent(depth)}>
          <span className="wiki-chevron-space" />
          <NodeIcon type={node.type} />
          <input
            autoFocus
            className="wiki-create-input"
            value={renameTitle}
            onChange={e => setRenameTitle(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') submitRename()
              if (e.key === 'Escape') { renameLock.current = true; setRenamingId(null); setRenameTitle('') }
            }}
            onBlur={submitRename}
          />
        </li>
      ) : (
        <li key={node.id} className={`wiki-row${node.id === openId ? ' open' : ''}`} style={indent(depth)}>
          <button
            className="wiki-row-main"
            onClick={() => isFolder ? toggle(node.id) : onOpen(node.id)}
          >
            {isFolder
              ? <span className={`wiki-chevron${isOpen ? ' open' : ''}`} aria-hidden="true"><Icon name="right" size={12} /></span>
              : <span className="wiki-chevron-space" />}
            <NodeIcon type={node.type} />
            <span className="wiki-row-title">{node.title}</span>
          </button>
          <span className="wiki-row-actions">
            {isFolder && (
              <>
                <button className="wiki-row-btn" title={L.wiki.newDocHere} aria-label={L.wiki.newDocHere} onClick={() => startCreate(node.id, 'doc')}><Icon name="plus" size={14} /></button>
                <button className="wiki-row-btn" title={L.wiki.newFolderHere} aria-label={L.wiki.newFolderHere} onClick={() => startCreate(node.id, 'folder')}>
                  <NodeIcon type="folder" />
                </button>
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
      const inner = renderLevel(node.id, depth + 1)
      const empty = inner.length === 0 && !(creating?.parentId === node.id)
      return [
        row,
        ...inner,
        createRow(node.id, depth + 1),
        empty && <li key={node.id + ':empty'} className="wiki-row-empty" style={indent(depth + 1)}>{L.wiki.emptyFolder}</li>,
      ].filter(Boolean)
    })

  const tree = renderLevel(null, 0)

  // ===== 트리 =====
  return (
    <div className="wiki-view">
      <div className="wiki-bar">
        <span className="wiki-bar-title">{L.common.notes}</span>
        <div className="wiki-bar-actions">
          <button className="wiki-add-btn" onClick={() => startCreate(null, 'folder')} title={L.wiki.newFolder}>{L.wiki.addFolder}</button>
          <button className="wiki-add-btn" onClick={() => startCreate(null, 'doc')} title={L.wiki.newDoc}>{L.wiki.addDoc}</button>
        </div>
      </div>

      <ul className="wiki-list">
        {tree}
        {createRow(null, 0)}
        {tree.length === 0 && !creating && (
          <li className="wiki-empty">{L.wiki.empty}<div className="empty-hint">{L.wiki.emptyHint}</div></li>
        )}
      </ul>
    </div>
  )
}
