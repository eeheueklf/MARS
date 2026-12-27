import { useEffect, useState } from 'react'
import { L } from '../i18n'

const PHOTO_PX = 900  // 긴 쪽을 이만큼으로 줄여 담는다

// 고른 사진을 줄여서 파일로 담는다 — 읽거나 담지 못하면 던진다
export async function storePhoto(source: Blob | HTMLImageElement): Promise<{ photo: string; ratio: number }> {
  const image = await createImageBitmap(source)
  const k = Math.min(1, PHOTO_PX / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * k))
  canvas.height = Math.max(1, Math.round(image.height * k))
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/webp', 0.82))
  if (!blob) throw new Error('[board] photo encoding failed')
  const photo = `${crypto.randomUUID()}.webp`
  await window.api.savePhoto(photo, new Uint8Array(await blob.arrayBuffer()))
  return { photo, ratio: canvas.height / canvas.width }
}

const loaded = new Map<string, string>()  // 한 번 읽은 사진 — 해를 넘겼다 돌아와도 바로 보인다

// 앱에 든 사진 — 저장하지 않고 주소 그대로 판에 보인다. 놓기로 하면 storeBundled 로 담는다
export function previewPhoto(url: string): string {
  loaded.set(url, url)
  return url
}
export async function storeBundled(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return storePhoto(image)
}

export function BoardPhoto({ name, ratio }: { name: string; ratio: number }) {
  const [src, setSrc] = useState(loaded.get(name))
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    if (loaded.has(name)) return
    let alive = true
    window.api.loadPhoto(name).catch(() => null).then(url => {
      if (url) loaded.set(name, url)
      if (alive) url ? setSrc(url) : setMissing(true)
    })
    return () => { alive = false }
  }, [name])
  const style = { aspectRatio: 1 / ratio }
  return src ? <img src={src} alt="" draggable={false} style={style} /> : <div className="rb-nophoto" style={style}>{missing && L.roadmap.photoMissing}</div>
}
