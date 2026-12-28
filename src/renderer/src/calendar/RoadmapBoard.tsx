import { KeyboardEvent, PointerEvent, ReactNode, forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import { SHAPES, type Area, type BoardItem, type Shape } from '../types/goal'
import type { RoadmapState } from '../hooks/useRoadmap'
import { useDismiss } from '../hooks/useDismiss'
import { VIEW_ONLY } from '../hooks/useRecords'
import { BOARD_HEIGHT, BOARD_WIDTH, MAX_PHOTOS, freeSpot, movedTo, shapeOf, topZ, turned } from './board'
import { shapePictures } from './GoalOrb'
import { BoardPhoto } from './BoardPhoto'
import { encodePhoto, preparePhotos } from './photoWork'

const MAX_SCALE = 1.4
const DEG = 180 / Math.PI
const PAPERS = 4  // 종이 스티커의 색 (theme.css 의 --paper-*)
const MENU = { w: 140, h: 124 }
const SHAPE_MENU = { w: 340, h: 156 }
const NOTE = { w: 340, h: 230 }
const TEXT = { paper: { w: 190, size: 17 }, hand: { w: 260, size: 30 } }

const tilt = () => Math.round((Math.random() * 8 - 4) * 10) / 10

export interface BoardHandle {
  addPhotos: (files: Iterable<File>, at?: { clientX: number; clientY: number }) => void
  pickPhoto: () => void
  write: (kind: 'paper' | 'hand') => void
}

interface Props {
  year: string
  items: BoardItem[]              // 이 해의 판에 보일 것 (board.ts 의 boardOf)
  roadmap: RoadmapState
  orb: (area: Area, shape: Shape) => ReactNode
  areaName: (area: Area) => string
  onArea: (area: Area) => void    // 입체 아이콘을 눌렀다
  onNotice: (text: string) => void
  noteAt?: Area                   // 쪽지를 붙일 입체 아이콘
  note: (orb: Element | null) => ReactNode
  children: ReactNode             // 판의 바탕 — 해의 숫자
}

// 로드맵의 판 — 사진과 글, 입체 아이콘을 겹쳐 놓는다. 끌면 옮기고, 모서리를 끌면 키우고 돌린다.
// 고른 것(포커스)만 모서리 손잡이와 떼는 버튼이 보인다. 빈 곳을 두 번 누르면 그 자리에 붙일 것을 고르는 창이 뜬다
export const RoadmapBoard = forwardRef<BoardHandle, Props>(function RoadmapBoard({ year, items, roadmap, orb, areaName, onArea, onNotice, noteAt, note, children }, handle) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [height, setHeight] = useState(0)  // 판이 차지한 높이 — 창에 남는 만큼 늘어난다
  const [bottom, setBottom] = useState(0)
  const [live, setLive] = useState<Partial<BoardItem> | null>(null)  // 끄는 중인 것의 자리 — 놓을 때 저장한다
  const [editing, setEditing] = useState<BoardItem | null>(null)     // 쓰는 중인 글 (새 글이면 아직 목록에 없다)

  const [adding, setAdding] = useState<{ clientX: number; clientY: number; left: number; top: number } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const photoAt = useRef<{ clientX: number; clientY: number }>()
  useDismiss(menuRef, !!adding, () => setAdding(null))
  const [shaping, setShaping] = useState<{ item: BoardItem; opener: HTMLElement; left: number; top: number; pictures: string[] } | null>(null)  // 모양을 고르고 있는 입체 아이콘
  const shapeRef = useRef<HTMLDivElement>(null)
  useDismiss(shapeRef, !!shaping, () => setShaping(null), shaping?.opener)

  useLayoutEffect(() => {
    const el = ref.current!
    const measure = () => {
      setScale(Math.min(MAX_SCALE, el.clientWidth / BOARD_WIDTH))
      setHeight(el.clientHeight)
    }
    measure()
    const ob = new ResizeObserver(measure)
    ob.observe(el)
    return () => ob.disconnect()
  }, [])
  // 놓인 것이 다 보이게 판이 늘어난다
  useLayoutEffect(() => {
    if (live) return  // 끄는 동안에는 아래 판이 밀리지 않게
    setBottom(Math.max(0, ...[...ref.current!.querySelectorAll<HTMLElement>('.rb-item')].map(e => e.offsetTop + e.offsetHeight)))
  })

  const needed = Math.max(BOARD_HEIGHT, bottom + 16) * scale
  // 남는 높이의 가운데에 놓는다. 아래에 더 놓은 것이 있으면 그것이 들어갈 만큼만 내려, 놓을 때마다 판이 움직이지 않게 한다
  const top = Math.max(0, Math.min((height - BOARD_HEIGHT * scale) / 2, height - needed))

  const nameOf = (t: BoardItem) => t.area ? areaName(t.area) : t.text ?? L.roadmap.photo
  const toBoard = (p: { clientX: number; clientY: number }) => {
    const box = ref.current!.querySelector('.rb-sheet')!.getBoundingClientRect()
    return { x: (p.clientX - box.left) / scale, y: (p.clientY - box.top) / scale }
  }

  const latest = useRef({ items, year })
  latest.current = { items, year }
  const addPhotos: BoardHandle['addPhotos'] = async (files, at) => {
    if (VIEW_ONLY || !ref.current) return
    const images = [...files].filter(f => f.type.startsWith('image/'))
    if (!images.length) return onNotice(L.roadmap.onlyPhotos)
    const room = Math.max(0, MAX_PHOTOS - items.filter(t => t.photo).length)
    const from = at && toBoard(at)
    const active = () => !!ref.current && latest.current.year === year
    const read = await preparePhotos(images.slice(0, room), encodePhoto, active)
    if (!read || !active()) return
    const current = latest.current.items
    const available = Math.max(0, MAX_PHOTOS - current.filter(t => t.photo).length)
    const photos = read.slice(0, available)
    const made: BoardItem[] = []
    for (const { photo, ratio } of photos) {
      const w = ratio > 1 ? 160 : 220
      const all = [...current, ...made]
      const place = from
        ? movedTo({ x: from.x - w / 2, y: from.y - w * ratio / 2, w, turn: 0 }, made.length * 36, made.length * 28)
        : freeSpot(all, w, w * ratio)
      made.push({ id: crypto.randomUUID(), year, ...place, w, turn: tilt(), z: topZ(all) + 1, photo, ratio })
    }
    if (made.length && !roadmap.addPhotos(L.roadmap.photo, made, photos)) return onNotice(L.roadmap.photoFailed)
    if (images.length > Math.min(available, room)) onNotice(L.roadmap.photosFull(MAX_PHOTOS))
    else if (made.length < images.length) onNotice(L.roadmap.photoFailed)
  }

  const openMenu = (clientX: number, clientY: number) => {
    const box = ref.current!.getBoundingClientRect()
    setAdding({ clientX, clientY, left: Math.min(clientX - box.left, box.width - MENU.w), top: Math.min(clientY - box.top, box.height - MENU.h) })
  }
  const openShapes = (item: BoardItem, opener: HTMLElement) => {
    if (shaping?.item.id === item.id) return setShaping(null)
    const box = ref.current!.getBoundingClientRect()
    const at = opener.getBoundingClientRect()
    setShaping({
      item, opener, pictures: shapePictures(item.area!),
      left: Math.max(0, Math.min(at.right - box.left + 6, box.width - SHAPE_MENU.w)),
      top: Math.max(0, Math.min(at.top - box.top, box.height - SHAPE_MENU.h)),
    })
  }
  // 자리를 누르지 않고 고르면(오른쪽 위 메뉴) 빈자리에 놓는다
  const write = (kind: keyof typeof TEXT, spot?: { clientX: number; clientY: number }) => {
    const { w, size } = TEXT[kind]
    const at = spot && toBoard(spot)
    const place = at ? movedTo({ x: Math.min(at.x, BOARD_WIDTH - w), y: at.y - size, w, turn: 0 }, 0, 0) : freeSpot(items, w, size * 2)
    setEditing({
      id: crypto.randomUUID(), year, ...place, w, size, turn: tilt(), z: topZ(items) + 1, text: '',
      ...(kind === 'paper' ? { paper: items.filter(t => t.paper !== undefined).length % PAPERS } : {}),
    })
  }
  const pickPhoto = (spot?: { clientX: number; clientY: number }) => {
    photoAt.current = spot
    fileRef.current!.click()
  }
  useImperativeHandle(handle, () => ({ addPhotos, pickPhoto: () => pickPhoto(), write: kind => write(kind) }))
  const choices = [[L.roadmap.photo, () => pickPhoto(adding!)], [L.roadmap.sticker, () => write('paper', adding!)], [L.roadmap.hand, () => write('hand', adding!)]] as const

  const startDrag = (e: PointerEvent<HTMLElement>, t: BoardItem) => {
    if (e.button || editing?.id === t.id || (e.target as HTMLElement).closest('.rb-tools')) return
    const el = e.currentTarget
    e.preventDefault()  // 글자가 골라지지 않게 — 대신 포커스는 직접 준다
    el.focus({ preventScroll: true })
    const corner = !!(e.target as HTMLElement).closest('.rb-corner')
    const height = el.offsetHeight
    const from = toBoard(e)
    const center = { x: t.x + t.w / 2, y: t.y + height / 2 }
    const reach = Math.hypot(from.x - center.x, from.y - center.y)
    const angle = Math.atan2(from.y - center.y, from.x - center.x)
    let place: Partial<BoardItem> | null = null
    const onMove = (ev: globalThis.PointerEvent) => {
      if (VIEW_ONLY) return
      const p = toBoard(ev)
      if (!place && Math.hypot(p.x - from.x, p.y - from.y) < 4) return
      place = corner
        ? turned(t, height, Math.hypot(p.x - center.x, p.y - center.y) / reach, (Math.atan2(p.y - center.y, p.x - center.x) - angle) * DEG)
        : movedTo(t, p.x - from.x, p.y - from.y)
      setLive({ id: t.id, ...place, z: topZ(items) + 1 })
    }
    const onEnd = (ev: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      setLive(null)
      if (ev.type !== 'pointerup') return
      if (place) roadmap.patchItem(nameOf(t), t, { ...place, z: t.z === topZ(items) ? t.z : topZ(items) + 1 })
      else if (t.area && !corner) onArea(t.area)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  const removable = (t: BoardItem) => !t.area
  const remove = (t: BoardItem) => roadmap.removeItem(nameOf(t), t)
  const canWrite = (t: BoardItem) => !VIEW_ONLY && t.text !== undefined

  const onKey = (e: KeyboardEvent<HTMLElement>, t: BoardItem) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return
    const step = { ArrowUp: [0, -8], ArrowDown: [0, 8], ArrowLeft: [-8, 0], ArrowRight: [8, 0] }[e.key]
    if (e.key === 'Enter' && t.area) onArea(t.area)
    else if (e.key === 'Enter' && canWrite(t)) setEditing(t)
    else if (e.key === 'Escape') e.currentTarget.blur()
    else if (step && !VIEW_ONLY) roadmap.patchItem(nameOf(t), t, movedTo(t, step[0], step[1]))
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !VIEW_ONLY && removable(t)) remove(t)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const finishText = (text: string | null) => {
    const t = editing
    setEditing(null)
    if (!t || text === null) return
    const next = text.trim()
    if (!items.some(x => x.id === t.id)) { if (next) roadmap.addItems(next, [{ ...t, text: next }]) }
    else if (!next) { if (t.text) remove(t) }
    else if (next !== t.text) roadmap.patchItem(next, t, { text: next })
  }

  const content = (t: BoardItem, writing: boolean) => {
    if (t.area) return orb(t.area, shapeOf(t))
    if (t.photo) return <BoardPhoto name={t.photo} ratio={t.ratio!} />
    const look = t.paper === undefined ? 'rb-hand' : 'rb-paper'
    const paper = t.paper === undefined ? undefined : { background: `var(--paper-${t.paper % PAPERS})` }
    if (writing) return <TextBox className={look} style={paper} text={t.text ?? ''} onDone={finishText} />
    return <div className={look} style={paper}>{t.text}</div>
  }

  // 쪽지는 아이콘의 오른쪽에, 자리가 없으면 왼쪽에, 둘 다 좁으면 넓은 쪽에 붙는다. 판과 달리 줄어들지 않아 작은 창에서도 읽힌다
  const noteOrb = noteAt && items.find(t => t.area === noteAt)
  const noteSpot = () => {
    const t = { ...noteOrb!, ...(live?.id === noteOrb!.id ? live : {}) }
    const width = Math.min(BOARD_WIDTH * scale, ref.current?.clientWidth ?? Infinity)
    const right = (t.x + t.w * 0.9) * scale
    const before = (t.x + t.w * 0.1) * scale - NOTE.w
    const left = right + NOTE.w <= width || width - right > before + NOTE.w ? right : before
    return { left: Math.max(0, Math.min(left, width - NOTE.w)), top: Math.max(20, Math.min(top + (t.y + t.w * 0.2) * scale, height - NOTE.h)), width: NOTE.w }
  }
  useEffect(() => { if (noteAt) ref.current!.querySelector('.rb-note')?.scrollIntoView({ block: 'nearest' }) }, [noteAt])

  const draft = editing && !items.some(t => t.id === editing.id) ? [editing] : []
  return (
    <section
      className="rb"
      ref={ref}
      aria-label={L.roadmap.board}
      style={{ minHeight: needed }}
      tabIndex={VIEW_ONLY ? undefined : 0}
      onDoubleClick={e => { if (!VIEW_ONLY && !(e.target as HTMLElement).closest('.rb-item, .rb-add, .rb-note, button')) openMenu(e.clientX, e.clientY) }}
      onKeyDown={e => {
        if (VIEW_ONLY || e.key !== 'Enter' || e.target !== e.currentTarget) return
        e.preventDefault()
        const box = e.currentTarget.getBoundingClientRect()
        openMenu(box.left + box.width / 2, box.top + box.height / 2)
      }}
    >
      <div className="rb-sheet" style={{ top, width: BOARD_WIDTH, scale: String(scale) }}>
        {children}
        {[...items, ...draft].map(saved => {
          const t = live?.id === saved.id ? { ...saved, ...live } : saved
          const writing = editing?.id === t.id
          return (
            <div
              key={t.id}
              className={`rb-item${t.area ? ' orb' : ''}${t.photo ? ' photo' : ''}${live?.id === t.id ? ' dragging' : ''}`}
              style={{ left: t.x, top: t.y, width: t.area || t.photo || writing ? t.w : undefined, maxWidth: t.area || t.photo ? undefined : t.w, zIndex: t.z, rotate: `${writing ? 0 : t.turn}deg`, fontSize: t.size }}
              data-area={t.area}
              tabIndex={writing ? undefined : 0}
              role={t.area ? 'button' : 'group'}
              aria-label={nameOf(t)}
              onPointerDown={e => startDrag(e, saved)}
              onKeyDown={e => onKey(e, saved)}
              onDoubleClick={() => { if (canWrite(t)) setEditing(saved) }}
            >
              {content(t, writing)}
              {!VIEW_ONLY && !writing && <>
                {removable(t) && (
                  <span className="rb-tools">
                    {t.paper !== undefined && Array.from({ length: PAPERS }, (_, i) => (
                      <button key={i} className="rb-color" style={{ background: `var(--paper-${i})` }} aria-pressed={i === t.paper} aria-label={`${L.common.color} ${i + 1}`} onClick={() => roadmap.patchItem(nameOf(t), saved, { paper: i })} />
                    ))}
                    <button className="rb-del" onClick={() => remove(saved)} title={L.common.delete} aria-label={`${nameOf(t)} ${L.common.delete}`}><Icon name="close" size={12} /></button>
                  </span>
                )}
                {t.area && (
                  <span className="rb-tools">
                    <button className="rb-shape" onClick={e => openShapes(saved, e.currentTarget)} aria-expanded={shaping?.item.id === t.id} aria-label={`${nameOf(t)} ${L.roadmap.shape}`}>{L.roadmap.shape}</button>
                  </span>
                )}
                <span className="rb-corner" />
              </>}
            </div>
          )
        })}
      </div>
      {!VIEW_ONLY && !adding && !editing && !noteAt && !items.some(t => !t.area) && <p className="rb-hint">{L.roadmap.addHint}</p>}
      {noteOrb && <div className="rb-note" style={noteSpot()}>{note(ref.current?.querySelector(`[data-area='${noteAt}']`) ?? null)}</div>}
      {adding && (
        <div ref={menuRef} className="cal-range-pop cal-goal-pop cal-goal-list rb-add" style={{ left: adding.left, top: adding.top }} role="dialog" aria-label={L.roadmap.add}>
          {choices.map(([label, onPick], i) => <button key={label} autoFocus={!i} onClick={() => { setAdding(null); onPick() }}>{label}</button>)}
        </div>
      )}
      {shaping && (
        <div ref={shapeRef} className="cal-range-pop rb-shapes" style={{ left: shaping.left, top: shaping.top, width: SHAPE_MENU.w }} role="dialog" aria-label={L.roadmap.shape}>
          {SHAPES.map((shape, i) => (
            <button
              key={shape}
              autoFocus={shape === shapeOf(shaping.item)}
              aria-pressed={shape === shapeOf(shaping.item)}
              title={L.roadmap.shapes[shape]}
              aria-label={L.roadmap.shapes[shape]}
              onClick={() => { setShaping(null); roadmap.patchItem(nameOf(shaping.item), shaping.item, { shape }) }}
            >{shaping.pictures[i] ? <img src={shaping.pictures[i]} alt="" /> : L.roadmap.shapes[shape]}</button>
          ))}
        </div>
      )}
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={e => {
        const files = [...e.currentTarget.files!]
        e.currentTarget.value = ''  // 같은 사진을 다시 골라도 놓이게
        if (files.length) addPhotos(files, photoAt.current)
      }} />
    </section>
  )
})

// 판 위에서 바로 쓰는 칸 — 떠나면 저장하고, Esc 면 버린다. Enter 는 줄을 바꾼다
function TextBox({ className, style, text, onDone }: { className: string; style?: React.CSSProperties; text: string; onDone: (text: string | null) => void }) {
  const done = useRef(false)
  const finish = (value: string | null) => {
    if (done.current) return
    done.current = true
    onDone(value)
  }
  return (
    <textarea
      className={className}
      style={style}
      defaultValue={text}
      rows={1}
      autoFocus
      placeholder={L.roadmap.write}
      aria-label={L.roadmap.write}
      onFocus={e => e.currentTarget.setSelectionRange(text.length, text.length)}
      onBlur={e => finish(e.currentTarget.value)}
      onKeyDown={e => {
        e.stopPropagation()
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) finish(null)
      }}
    />
  )
}
