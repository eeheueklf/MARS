import { useEffect, useRef, useState } from 'react'
import { WikiNode } from '../types/wiki'
import { useWiki } from '../hooks/useWiki'
import { formatDate } from '../utils/date'

// 목록 미리보기용: 공백 정리 후 앞부분만
function preview(text: string, max = 40): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > max ? t.slice(0, max) + '…' : t
}

export function WikiView() {
  const { nodes, createFolder, createDoc, renameNode, updateContent, removeNode } = useWiki()
  const [folderId, setFolderId] = useState<string | null>(null)
  const [openDocId, setOpenDocId] = useState<string | null>(null)
  const [creating, setCreating] = useState<null | 'folder' | 'doc'>(null)
  const [newTitle, setNewTitle] = useState('')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameTitle, setRenameTitle] = useState('')
  // Enter와 onBlur가 동시에 submit을 호출해 중복 실행되는 것 방지
  const createLock = useRef(false)
  const renameLock = useRef(false)

  const byId = (id: string | null) => nodes.find(n => n.id === id) ?? null
  const openDoc = openDocId ? byId(openDocId) : null

  // 열려 있던 문서가 (다른 창에서) 삭제되면 목록으로 복귀
  useEffect(() => {
    if (openDocId && !nodes.some(n => n.id === openDocId)) setOpenDocId(null)
  }, [nodes, openDocId])

  // 현재 폴더 경로 (최상위 → 현재)
  const breadcrumb: WikiNode[] = []
  for (let cur = byId(folderId); cur; cur = byId(cur.parentId)) breadcrumb.unshift(cur)

  const children = nodes
    .filter(n => n.parentId === folderId)
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1
      return a.order - b.order || a.title.localeCompare(b.title)
    })

  const startCreate = (type: 'folder' | 'doc') => {
    createLock.current = false
    setCreating(type)
    setNewTitle('')
  }

  const submitCreate = () => {
    if (createLock.current) return
    createLock.current = true
    const title = newTitle.trim()
    if (title && creating) {
      if (creating === 'folder') {
        createFolder(folderId, title)
      } else {
        const doc = createDoc(folderId, title)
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
      ? `'${node.title}' 폴더와 그 안의 모든 문서를 삭제할까요?`
      : `'${node.title}' 문서를 삭제할까요?`
    if (window.confirm(msg)) removeNode(node.id)
  }

  // ===== 문서 편집 화면 =====
  if (openDoc) {
    return (
      <DocEditor
        key={openDoc.id}
        node={openDoc}
        parentTitle={byId(openDoc.parentId)?.title ?? '노트'}
        onBack={() => setOpenDocId(null)}
        onSave={content => updateContent(openDoc.id, content)}
      />
    )
  }

  // ===== 탐색 화면 =====
  return (
    <div className="wiki-view">
      <div className="wiki-bar">
        <div className="wiki-crumbs">
          <button className="wiki-crumb" onClick={() => setFolderId(null)}>노트</button>
          {breadcrumb.map(n => (
            <span key={n.id}>
              <span className="wiki-crumb-sep">/</span>
              <button className="wiki-crumb" onClick={() => setFolderId(n.id)}>{n.title}</button>
            </span>
          ))}
        </div>
        <div className="wiki-bar-actions">
          <button className="wiki-add-btn" onClick={() => startCreate('folder')}>+ 폴더</button>
          <button className="wiki-add-btn" onClick={() => startCreate('doc')}>+ 글</button>
        </div>
      </div>

      {creating && (
        <div className="wiki-create">
          <span className="wiki-item-icon">{creating === 'folder' ? '📁' : '📄'}</span>
          <input
            autoFocus
            className="wiki-create-input"
            value={newTitle}
            placeholder={creating === 'folder' ? '폴더 이름' : '문서 제목'}
            onChange={e => setNewTitle(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') submitCreate()
              if (e.key === 'Escape') { setCreating(null); setNewTitle('') }
            }}
            onBlur={submitCreate}
          />
        </div>
      )}

      <ul className="wiki-list">
        {children.length === 0 && !creating && (
          <li className="wiki-empty">비어 있어요. 폴더나 글을 추가해 보세요.</li>
        )}
        {children.map(node => (
          <li key={node.id} className="wiki-item">
            {renamingId === node.id ? (
              <>
                <span className="wiki-item-icon">{node.type === 'folder' ? '📁' : '📄'}</span>
                <input
                  autoFocus
                  className="wiki-create-input"
                  value={renameTitle}
                  onChange={e => setRenameTitle(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') submitRename()
                    if (e.key === 'Escape') { setRenamingId(null); setRenameTitle('') }
                  }}
                  onBlur={submitRename}
                />
              </>
            ) : (
              <>
                <button
                  className="wiki-item-main"
                  onClick={() => node.type === 'folder' ? setFolderId(node.id) : setOpenDocId(node.id)}
                >
                  <span className="wiki-item-icon">{node.type === 'folder' ? '📁' : '📄'}</span>
                  <span className="wiki-item-title">{node.title}</span>
                  {node.type === 'doc' && node.content && (
                    <span className="wiki-item-preview">{preview(node.content, 40)}</span>
                  )}
                  <span className="wiki-item-time">{formatDate(node.updatedAt)}</span>
                </button>
                <div className="wiki-item-actions">
                  <button
                    className="wiki-item-btn"
                    title="이름 바꾸기"
                    onClick={() => { renameLock.current = false; setRenamingId(node.id); setRenameTitle(node.title) }}
                  >✎</button>
                  <button
                    className="wiki-item-btn wiki-item-del"
                    title="삭제"
                    onClick={() => handleRemove(node)}
                  >×</button>
                </div>
              </>
            )}
          </li>
        ))}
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
        <button className="wiki-back" onClick={onBack}>← {parentTitle}</button>
        <span className="wiki-editor-title">{node.title}</span>
        {saveStatus && (
          <span className="wiki-save-status">{saveStatus === 'saved' ? '저장됨' : '…'}</span>
        )}
      </div>

      <textarea
        autoFocus
        className="wiki-textarea"
        value={content}
        onChange={e => handleChange(e.target.value)}
        placeholder="문서 내용을 입력하세요"
      />
    </div>
  )
}
