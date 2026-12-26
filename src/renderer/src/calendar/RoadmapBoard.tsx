import { KeyboardEvent, PointerEvent, ReactNode, forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { L } from '../i18n'
import { Icon } from '../components/Icon'
import type { BoardItem } from '../types/goal'
import type { Roadmap } from '../hooks/useRoadmap'
import { VIEW_ONLY } from '../hooks/useRecords'
import { BOARD_WIDTH, MAX_PHOTOS, PIECE, freeSpot, movedTo, topZ, turned } from './board'

const SCALE = { min: 0.8, max: 1.3 }  // 창이 좁으면 이보다 줄이지 않고 옆으로 스크롤한다 (글자를 읽을 수 있게)
const PAGE_PADDING = 32   // .rm-page 의 좌우 여백
const PHOTO_PX = 900     // 사진은 긴 쪽을 이만큼으로 줄여 담는다
const TEXT = { w: 220, size: 16 }
const DEG = 180 / Math.PI

const tilt = () => Math.round((Math.random() * 6 - 3) * 10) / 10

async function readPhoto(file: File): Promise<{ src: string; ratio: number }> {
  const image = await createImageBitmap(file)
  const k = Math.min(1, PHOTO_PX / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * k))
  canvas.height = Math.max(1, Math.round(image.height * k))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return { src: canvas.toDataURL('image/webp', 0.82), ratio: canvas.height / canvas.width }
}

export interface BoardHandle {
  addPhotos: (files: Iterable<File>, at?: { clientX: number; clientY: number }) => void
  write: () => void
  top: () => number  // 지금 보이는 곳의 맨 위 — 새것을 여기부터 놓는다
}

interface Props {
  roadmap: Roadmap
  nameOf: (t: BoardItem) => string
  piece: (t: BoardItem) => ReactNode  // 목표와 이어진 조각의 속
  onRemove: (t: BoardItem) => void
  onNotice: (text: string) => void
}

// 로드맵의 판 — 목표와 사진을 놓고, 빈 곳을 두 번 눌러 글을 쓴다. 끌면 옮기고, 모서리를 끌면 키우고 돌린다.
// 고른 것(포커스)만 모서리 손잡이와 떼는 버튼이 보인다
export const RoadmapBoard = forwardRef<BoardHandle, Props>(function RoadmapBoard({ roadmap, nameOf, piece, onRemove, onNotice }, handle) {
  const items = roadmap.board
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [bottom, setBottom] = useState(0)
  const [live, setLive] = useState<Partial<BoardItem> | null>(null)  // 끄는 중인 것의 자리 — 놓을 때 저장한다
  const [editing, setEditing] = useState<BoardItem | null>(null)     // 쓰는 중인 글 (새 글이면 아직 목록에 없다)

  useLayoutEffect(() => {
    const page = ref.current!.closest('.rm-scroll')!  // 판이 아니라 보이는 폭으로 잰다 — 판은 오른쪽에 놓은 것만큼 넓어진다
    const measure = () => setScale(Math.min(SCALE.max, Math.max(SCALE.min, (page.clientWidth - PAGE_PADDING) / BOARD_WIDTH)))
    measure()
    const ob = new ResizeObserver(measure)
    ob.observe(page)
    return () => ob.disconnect()
  }, [])
  // 놓인 것이 다 보이게 판이 늘어난다
  useLayoutEffect(() => {
    const ends = [...ref.current!.querySelectorAll<HTMLElement>('.rb-item')].map(e => e.offsetTop + e.offsetHeight)
    setBottom(Math.max(0, ...ends))
  })

  const toBoard = (p: { clientX: number; clientY: number }) => {
    const box = ref.current!.getBoundingClientRect()
    return { x: (p.clientX - box.left) / scale, y: (p.clientY - box.top) / scale }
  }
  const width = () => ref.current!.clientWidth / scale
  const openText = (x: number, y: number) =>
    setEditing({ id: crypto.randomUUID(), ...movedTo({ ...TEXT, x, y, turn: 0 }, 0, 0, width()), ...TEXT, turn: 0, z: topZ(items) + 1, text: '' })

  const top = () => Math.max(0, (ref.current!.closest('.rm-scroll')!.getBoundingClientRect().top - ref.current!.getBoundingClientRect().top) / scale)

  useImperativeHandle(handle, () => ({
    top,
    addPhotos: async (files, at) => {
      const images = [...files].filter(f => f.type.startsWith('image/'))
      if (!images.length) return onNotice(L.board.onlyPhotos)
      const room = MAX_PHOTOS - items.filter(t => t.src).length
      const read = await Promise.allSettled(images.slice(0, Math.max(0, room)).map(readPhoto))
      const from = at && toBoard(at)
      const made: BoardItem[] = []
      for (const r of read) {
        if (r.status === 'rejected') continue
        const { src, ratio } = r.value
        const w = ratio > 1 ? 180 : 260
        const all = [...items, ...made]
        const place = from
          ? movedTo({ x: from.x - w / 2, y: from.y - w * ratio / 2, w, turn: 0 }, made.length * 36, made.length * 28, width())
          : freeSpot(all, w, w * ratio, top())
        made.push({ id: crypto.randomUUID(), ...place, w, turn: tilt(), z: topZ(all) + 1, src, ratio })
      }
      if (made.length) roadmap.addToBoard(L.board.photo, made)
      if (images.length > room) onNotice(L.board.full(MAX_PHOTOS))
      else if (made.length < images.length) onNotice(L.board.unreadable)
    },
    write: () => {
      const { x, y } = freeSpot(items, TEXT.w, 60, top())
      openText(x, y)
    },
  }))

  const startDrag = (e: PointerEvent<HTMLElement>, t: BoardItem) => {
    if (VIEW_ONLY || e.button || editing?.id === t.id || (e.target as HTMLElement).closest('.rb-del')) return
    const el = e.currentTarget
    const field = (e.target as HTMLElement).closest('input')
    if (field && field === document.activeElement) return  // 쓰는 중인 칸 — 글자를 고르게 둔다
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
      const p = toBoard(ev)
      if (!place) {
        if (Math.hypot(p.x - from.x, p.y - from.y) < 4) return
        el.setPointerCapture(ev.pointerId)  // 끌기 시작한 뒤에만 — 조각 안의 버튼은 그냥 누르면 눌린다
      }
      place = corner
        ? turned(t, height, Math.hypot(p.x - center.x, p.y - center.y) / reach, (Math.atan2(p.y - center.y, p.x - center.x) - angle) * DEG)
        : movedTo(t, p.x - from.x, p.y - from.y, width())
      setLive({ id: t.id, ...place, z: topZ(items) + 1 })
    }
    const onEnd = (ev: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      setLive(null)
      if (!place && ev.type === 'pointerup') field?.select()  // 끌지 않았으면 그 칸을 고친다
      if (place && ev.type === 'pointerup') roadmap.updateOnBoard(nameOf(t), t.id, { ...place, z: t.z === topZ(items) ? t.z : topZ(items) + 1 })
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
  }

  const onKey = (e: KeyboardEvent<HTMLElement>, t: BoardItem) => {
    if (VIEW_ONLY || e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return
    const step = { ArrowUp: [0, -8], ArrowDown: [0, 8], ArrowLeft: [-8, 0], ArrowRight: [8, 0] }[e.key]
    if (step) roadmap.updateOnBoard(nameOf(t), t.id, movedTo(t, step[0], step[1], width()))
    else if (e.key === 'Delete' || e.key === 'Backspace') onRemove(t)
    else if (e.key === 'Enter' && t.kind) e.currentTarget.querySelector<HTMLElement>('input, button')?.focus()
    else if (e.key === 'Enter' && !t.src) setEditing(t)
    else if (e.key === 'Escape') e.currentTarget.blur()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const finishText = (text: string | null) => {
    const t = editing
    setEditing(null)
    if (!t || text === null) return
    const next = text.trim()
    if (!items.some(x => x.id === t.id)) { if (next) roadmap.addToBoard(next, [{ ...t, text: next }]) }
    else if (!next) roadmap.removeFromBoard(t.text!, t.id)
    else if (next !== t.text) roadmap.updateOnBoard(next, t.id, { text: next })
  }

  const right = Math.max(0, ...items.map(t => t.x + t.w))  // 넓은 창에서 오른쪽에 놓은 것도 좁은 창에서 스크롤해 볼 수 있게
  const draft = editing && !items.some(t => t.id === editing.id) ? [editing] : []
  return (
    <section className="rb" ref={ref} aria-label={L.board.title} style={{ minHeight: (bottom + 60) * scale, minWidth: right > BOARD_WIDTH ? right * scale : BOARD_WIDTH * SCALE.min }}
      onDoubleClick={e => {
        if (VIEW_ONLY || (e.target as HTMLElement).closest('.rb-item')) return
        const p = toBoard(e)
        openText(p.x - 6, p.y - 14)
      }}
    >
      {!items.length && !editing && !VIEW_ONLY && <p className="rb-hint">{L.board.hint}</p>}
      <div className="rb-sheet" style={{ width: BOARD_WIDTH, scale: String(scale) }}>
        {[...items, ...draft].map(saved => {
          const t = live?.id === saved.id ? { ...saved, ...live } : saved
          const writing = editing?.id === t.id
          return (
            <div
              key={t.id}
              className={`rb-item${t.kind ? ' piece' : ''}${live?.id === t.id ? ' dragging' : ''}`}
              style={{ left: t.x, top: t.y, width: t.w, zIndex: t.z, rotate: `${writing ? 0 : t.turn}deg`, fontSize: t.size }}
              tabIndex={VIEW_ONLY || writing ? undefined : 0}
              aria-label={nameOf(t)}
              onPointerDown={e => startDrag(e, saved)}
              onKeyDown={e => onKey(e, saved)}
              onDoubleClick={() => { if (!VIEW_ONLY && !t.src && !t.kind) setEditing(saved) }}
            >
              {t.kind ? <div style={{ zoom: t.w / PIECE[t.kind].w }}>{piece(saved)}</div>
                : t.src ? <img src={t.src} alt="" draggable={false} style={{ aspectRatio: 1 / t.ratio! }} />
                : writing ? <TextBox text={t.text!} onDone={finishText} />
                : <div className="rb-text">{t.text}</div>}
              {!VIEW_ONLY && !writing && <>
                <button className="rb-del" onClick={() => onRemove(saved)} title={L.common.delete} aria-label={`${nameOf(t)} ${L.common.delete}`}><Icon name="close" size={12} /></button>
                <span className="rb-corner" />
              </>}
            </div>
          )
        })}
      </div>
    </section>
  )
})

// 판 위에서 바로 쓰는 칸 — 떠나면 저장하고, Esc 면 버린다. Enter 는 줄을 바꾼다
function TextBox({ text, onDone }: { text: string; onDone: (text: string | null) => void }) {
  const done = useRef(false)
  const finish = (value: string | null) => {
    if (done.current) return
    done.current = true
    onDone(value)
  }
  return (
    <textarea
      className="rb-text"
      defaultValue={text}
      rows={1}
      autoFocus
      placeholder={L.board.write}
      aria-label={L.board.write}
      onFocus={e => e.currentTarget.setSelectionRange(text.length, text.length)}
      onPointerDown={e => e.stopPropagation()}
      onBlur={e => finish(e.currentTarget.value)}
      onKeyDown={e => {
        e.stopPropagation()
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) finish(null)
      }}
    />
  )
}
