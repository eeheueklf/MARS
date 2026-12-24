import { useEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from './Icon'
import { WikiNode } from '../types/wiki'
import { useWiki } from '../hooks/useWiki'
import { VIEW_ONLY } from '../hooks/useRecords'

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

// 트리 — 폴더는 목록 안에서 펼치고 접는다
export function WikiView({ foundId, onFound }: { foundId?: string; onFound: () => void }) {
  const { nodes, createFolder, createDoc, renameNode, updateContent, removeNode } = useWiki()
  const [expanded, setExpanded] = useState<Set<string>>(loadExpanded)
  const [openDocId, setOpenDocId] = useState<string | null>(null)
  const [creating, setCreating] = useState<Creating>(null)
  const [newTitle, setNewTitle] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameTitle, setRenameTitle] = useState('')
  // Enter와 onBlur가 동시에 submit을 호출해 중복 실행되는 것 방지
  const createLock = useRef(false)
  const renameLock = useRef(false)

  const byId = (id: string | null) => nodes.find(n => n.id === id) ?? null
  const openDoc = openDocId ? byId(openDocId) : null

  // 검색에서 고른 문서 열기 — 목록을 읽은 뒤에
  useEffect(() => {
    if (!foundId || !nodes.some(n => n.id === foundId)) return
    setOpenDocId(foundId)
    onFound()
  }, [nodes, foundId])

  // 열려 있던 문서가 (다른 창에서) 삭제되면 목록으로 복귀
  useEffect(() => {
    if (openDocId && !nodes.some(n => n.id === openDocId)) setOpenDocId(null)
  }, [nodes, openDocId])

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
        setOpenDocId(doc.id)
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

  const handleRemove = (node: WikiNode) => {
    const msg = node.type === 'folder'
      ? L.wiki.confirmDeleteFolder(node.title)
      : L.wiki.confirmDeleteDoc(node.title)
    if (window.confirm(msg)) removeNode(node.id)
  }

  // ===== 문서 편집 화면 =====
  if (openDoc) {
    return (
      <DocEditor
        key={openDoc.id}
        node={openDoc}
        parentTitle={byId(openDoc.parentId)?.title ?? L.common.notes}
        onBack={() => setOpenDocId(null)}
        onSave={content => updateContent(openDoc.id, content)}
      />
    )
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
        <li key={node.id} className="wiki-row" style={indent(depth)}>
          <button
            className="wiki-row-main"
            onClick={() => isFolder ? toggle(node.id) : setOpenDocId(node.id)}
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
            <button className="wiki-row-btn wiki-row-del" title={L.common.delete} aria-label={L.common.delete} onClick={() => handleRemove(node)}><Icon name="close" size={14} /></button>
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

interface EditorProps {
  node: WikiNode
  parentTitle: string
  onBack: () => void
  onSave: (content: string) => void
}

function DocEditor({ node, parentTitle, onBack, onSave }: EditorProps) {
  const [content, setContent] = useState(node.content ?? '')
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | ''>('')
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<string | null>(null)   // 저장 대기 중인 내용
  // onSave는 매 렌더 새로 만들어지므로 ref로 최신 참조 유지 (언마운트 flush용)
  const onSaveRef = useRef(onSave)
  onSaveRef.current = onSave

  // 언마운트(뒤로 가기·탭 전환) 시 대기 중인 내용을 유실 없이 저장
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      if (pending.current !== null) onSaveRef.current(pending.current)
    }
  }, [])

  const handleChange = (val: string) => {
    setContent(val)
    pending.current = val
    setSaveStatus('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      onSave(val)
      pending.current = null
      setSaveStatus('saved')
    }, 800)
  }

  return (
    <div className="wiki-editor">
      <div className="wiki-editor-bar">
        <button className="wiki-back" onClick={onBack}><Icon name="left" size={12} /> {parentTitle}</button>
        {saveStatus && (
          <span className="wiki-save-status">{saveStatus === 'saved' ? L.common.saved : '…'}</span>
        )}
      </div>
      <div className="wiki-editor-title">{node.title}</div>

      <textarea
        autoFocus
        className="wiki-textarea"
        // 보기 전용이면 읽기만 — 폴더의 파일이 바뀌면 바로 따라가게 받은 내용을 그대로 보여 준다
        value={VIEW_ONLY ? node.content ?? '' : content}
        readOnly={VIEW_ONLY}
        onChange={e => handleChange(e.target.value)}
        placeholder={VIEW_ONLY ? undefined : L.wiki.docPlaceholder}
      />
    </div>
  )
}
