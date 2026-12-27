import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../i18n'
import { Icon } from './Icon'
import { RepeatPop, ruleLabel } from './RepeatPop'
import { GoalButton, GoalPop, type GoalLink } from './GoalPop'
import { useBeside } from '../hooks/useBeside'
import { useDismiss } from '../hooks/useDismiss'
import type { AddOptions } from '../hooks/todoOps'
import type { TodoRepeat } from '../types/todo'
import type { Goal } from '../types/goal'
import { todayStr } from '../utils/date'

export type SideKind = 'todo' | 'memo' | 'note'

const KINDS: SideKind[] = ['todo', 'memo', 'note']
const kindName = (kind: SideKind) => ({ todo: L.common.todo, memo: L.common.memo, note: L.common.notes })[kind]

function KindPop({ opener, kind, onPick, onClose }: { opener: HTMLElement; kind: SideKind; onPick: (kind: SideKind) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, true, onClose, opener)
  useBeside(ref, opener)
  return createPortal(
    <div ref={ref} className="todo-repeat-pop side-kind-pop" role="dialog" aria-label={L.side.kind}>
      {KINDS.map(k => (
        <button key={k} className={k === kind ? 'active' : ''} aria-pressed={k === kind} onClick={() => onPick(k)}>{kindName(k)}</button>
      ))}
    </div>,
    document.body,
  )
}

interface Props {
  kind: SideKind
  onKind: (kind: SideKind) => void
  goals: Goal[]
  onTodo: (text: string, options: AddOptions) => void
  onMemo: (text: string) => void
  onDoc: (title: string) => void
  onFolder: (title: string) => void
}

// 사이드바 맨 아래의 적는 칸 — 종류를 바꿔도 적던 글은 남는다
export function SideAdd({ kind, onKind, goals, onTodo, onMemo, onDoc, onFolder }: Props) {
  const [text, setText] = useState('')
  const [rule, setRule] = useState<TodoRepeat>()
  const [link, setLink] = useState<GoalLink>({})
  const [folder, setFolder] = useState(false)  // 글 대신 폴더를 만든다
  const [pop, setPop] = useState<{ what: 'kind' | 'repeat' | 'goal'; opener: HTMLElement } | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const close = () => setPop(null)
  const toggle = (what: 'kind' | 'repeat' | 'goal', opener: HTMLElement) => setPop(pop?.what === what ? null : { what, opener })

  const submit = () => {
    // 줄바꿈은 메모에만 남긴다
    const value = kind === 'memo' ? text.trim() : text.trim().replace(/\s*\n\s*/g, ' ')
    if (!value) return
    if (kind === 'memo') onMemo(value)
    // 날짜 지정·일정은 캘린더에서 (칸 클릭 / 끌어다 놓기)
    else if (kind === 'todo') {
      onTodo(value, { repeat: rule, ...link })
      setRule(undefined)
      setLink({})
    } else {
      (folder ? onFolder : onDoc)(value)
      setFolder(false)
    }
    setText('')
    close()
    if (kind === 'memo') inputRef.current?.focus()
  }

  const placeholder = { todo: L.todo.placeholder, memo: L.memo.placeholder, note: folder ? L.wiki.addFolder : L.wiki.addDoc }[kind]

  return (
    <div className="side-add-row">
      <div className="side-add">
        <button className="side-add-kind" onClick={e => toggle('kind', e.currentTarget)} aria-expanded={pop?.what === 'kind'} title={L.side.kind} aria-label={`${L.side.kind}: ${kindName(kind)}`}>
          {kindName(kind)}<Icon name="down" size={12} />
        </button>
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => {
            // Enter 저장, 메모는 Shift+Enter 줄바꿈 (한글 조합 중 Enter 는 무시)
            if (e.key !== 'Enter' || e.nativeEvent.isComposing || (kind === 'memo' && e.shiftKey)) return
            e.preventDefault()
            submit()
          }}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        {kind === 'todo' && (
          <button
            className={`side-add-btn${rule || pop?.what === 'repeat' ? ' active' : ''}`}
            onClick={e => toggle('repeat', e.currentTarget)}
            aria-expanded={pop?.what === 'repeat'}
            title={rule ? ruleLabel(rule) : L.todo.repeat}
            aria-label={rule ? `${L.todo.repeat}: ${ruleLabel(rule)}` : L.todo.repeat}
          ><Icon name="repeat" size={14} />{(rule || !text) && <span>{rule ? ruleLabel(rule, true) : L.todo.repeat}</span>}</button>
        )}
        {kind === 'todo' && goals.length > 0 && (
          <GoalButton className="side-add-btn" size={14} goals={goals} link={link} open={pop?.what === 'goal'} onClick={opener => toggle('goal', opener)} />
        )}
        {kind === 'note' && (
          <button className={`side-add-btn${folder ? ' active' : ''}`} onClick={() => setFolder(!folder)} aria-pressed={folder} title={L.wiki.newFolder} aria-label={L.wiki.newFolder}><Icon name="folder" size={14} /></button>
        )}
        {text.trim() && <button className="side-add-btn" onClick={submit} title={L.common.add} aria-label={L.common.add}><Icon name="plus" /></button>}
      </div>
      {pop?.what === 'kind' && <KindPop opener={pop.opener} kind={kind} onPick={k => { onKind(k); close(); inputRef.current?.focus() }} onClose={close} />}
      {pop?.what === 'repeat' && <RepeatPop opener={pop.opener} rule={rule} today={todayStr()} optional onChange={setRule} onClose={close} />}
      {pop?.what === 'goal' && <GoalPop opener={pop.opener} goals={goals} link={link} countable onChange={setLink} onClose={close} />}
    </div>
  )
}
