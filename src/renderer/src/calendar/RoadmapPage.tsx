import { useEffect, useMemo, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { BoardItem, PieceKind } from '../types/goal'
import type { Roadmap } from '../hooks/useRoadmap'
import { VIEW_ONLY } from '../hooks/useRecords'
import { useWeekStart } from '../hooks/useSettings'
import type { Todo } from '../types/todo'
import { expandRepeats } from '../../../shared/repeat'
import { addDays, weekStartStr } from '../utils/date'
import { type BoardHandle, RoadmapBoard } from './RoadmapBoard'
import { GoalPiece, GraphPiece, WeekPiece } from './RoadmapPieces'
import { linkedItems } from './roadmap'

interface Props {
  roadmap: Roadmap
  records: Todo[]
  today: string
  onOpenItem: (t: Todo) => void  // 달력에서 그 일정으로
  undoName?: string              // 되돌릴 것의 이름 — 없으면 되돌릴 것이 없다
  onUndo: () => void
  onClose: () => void
}

// 본문 자리에 여는 로드맵 — 설정·노트처럼 달력을 잠시 대신한다.
// 정해진 칸이 없는 판 하나다: 목표, 이번 주 일정, 그래프, 사진, 글을 원하는 곳에 놓는다
export function RoadmapPage({ roadmap, records, today, onOpenItem, undoName, onUndo, onClose }: Props) {
  const { goals, board } = roadmap
  const closeRef = useRef<HTMLButtonElement>(null)
  const boardRef = useRef<BoardHandle>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  // 키보드로 열어도 바로 로드맵에서 이어 가게
  useEffect(() => closeRef.current?.focus(), [])
  const weekStart = useWeekStart()
  const week = useMemo(() => {
    const from = weekStartStr(today)
    const to = addDays(from, 6)
    return linkedItems(expandRepeats(records, from, to), goals, from, to)
  }, [records, goals, today, weekStart])

  // 사진을 놓지 못한 까닭 — 잠깐 보였다 사라진다
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(id)
  }, [notice])
  const [dropping, setDropping] = useState(false)
  useEffect(() => {
    if (VIEW_ONLY) return
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest?.('input, textarea') || !e.clipboardData?.files.length) return
      e.preventDefault()
      boardRef.current?.addPhotos(e.clipboardData.files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [])

  const [fresh, setFresh] = useState('')  // 방금 만든 목표 — 이름부터 쓰게 한다
  const goalOf = (t: BoardItem) => goals.find(g => g.id === t.goal)
  const pieceOf = (kind: PieceKind, goal: string) => board.find(t => t.kind === kind && t.goal === goal)
  const label = (kind: PieceKind, goal: string) => {
    const name = goals.find(g => g.id === goal)?.text ?? L.roadmap.noGoal
    return kind === 'goal' || kind === 'title' ? name : `${name} · ${kind === 'week' ? L.roadmap.weekPiece : L.roadmap.graphPiece}`
  }
  const nameOf = (t: BoardItem) => t.kind ? label(t.kind, t.goal!) : t.text ?? L.board.photo
  const toggle = (kind: PieceKind, goal: string, from: number) => {
    const old = pieceOf(kind, goal)
    if (old) roadmap.removeFromBoard(label(kind, goal), old.id)
    else roadmap.addPiece(label(kind, goal), kind, goal, from)
  }
  const remove = (t: BoardItem) => {
    const goal = (t.kind === 'goal' || t.kind === 'title') && goalOf(t)
    if (goal) roadmap.remove(goal)
    else roadmap.removeFromBoard(nameOf(t), t.id)
  }
  const piece = (t: BoardItem) => {
    const goal = goalOf(t)
    if (t.kind === 'week') return <WeekPiece goal={goal} linked={week.get(t.goal!)} onOpenItem={onOpenItem} />
    if (!goal) return null
    if (t.kind === 'graph') return <GraphPiece goal={goal} today={today} />
    return <GoalPiece goal={goal} roadmap={roadmap} linked={week.get(goal.id)} fresh={goal.id === fresh} shown={kind => !!pieceOf(kind, goal.id)} onToggle={kind => toggle(kind, goal.id, t.y)} />
  }

  return (
    <>
      <header className="cal-top rm-top">
        <h1 className="cal-title">{L.roadmap.title}</h1>
        <div className="cal-nav">
          <button ref={closeRef} className="cal-icon-btn" onClick={onClose} title={L.common.close} aria-label={L.common.close}><Icon name="close" /></button>
        </div>
      </header>
      <div className="cal-sheet">
        <div
          className={`rm-scroll${dropping ? ' dropping' : ''}`}
          onDragOver={e => { if (!VIEW_ONLY && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true) } }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false) }}
          onDrop={e => {
            setDropping(false)
            if (VIEW_ONLY || !e.dataTransfer.files.length) return
            e.preventDefault()
            boardRef.current?.addPhotos(e.dataTransfer.files, e)
          }}
        >
          <div className="rm-page">
            <RoadmapBoard ref={boardRef} roadmap={roadmap} nameOf={nameOf} piece={piece} onRemove={remove} onNotice={setNotice} />
          </div>
        </div>
      </div>
      {notice && <p className="rm-notice" role="status">{notice}</p>}
      {!VIEW_ONLY && (
        <div className="cal-bar rm-bar">
          <button className="cal-bar-btn cal-bar-text" onClick={() => setFresh(roadmap.add(L.roadmap.add, boardRef.current!.top()))}>{L.roadmap.add}</button>
          <button className="cal-bar-btn cal-bar-text" onClick={() => fileRef.current!.click()}>{L.board.addPhoto}</button>
          <button className="cal-bar-btn cal-bar-text" onClick={() => boardRef.current?.write()}>{L.board.addText}</button>
          <button className={`cal-bar-btn cal-bar-text${pieceOf('week', '') ? ' active' : ''}`} aria-pressed={!!pieceOf('week', '')} onClick={() => toggle('week', '', boardRef.current!.top())} title={L.roadmap.noGoalHint}>{L.roadmap.noGoal}</button>
          <button className="cal-bar-btn cal-bar-text" disabled={undoName === undefined} onClick={onUndo} title={undoName ? `${undoName} (Ctrl+Z)` : 'Ctrl+Z'}>{L.undo.undo}</button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => {
            const files = [...e.currentTarget.files!]
            e.currentTarget.value = ''  // 같은 사진을 다시 골라도 놓이게
            if (files.length) boardRef.current?.addPhotos(files)
          }} />
        </div>
      )}
    </>
  )
}
