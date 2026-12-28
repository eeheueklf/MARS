import { useEffect, useState } from 'react'
import { L } from '../i18n'
import { encodePhoto, photoCache } from './photoWork'

const loaded = photoCache()
const previews = new Set<string>() // 앱에 포함된 예시 사진만 허용한다
export function previewPhoto(url: string): string {
  previews.add(url)
  return url
}
export async function storeBundled(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return encodePhoto(image)
}

export function BoardPhoto({ name, ratio }: { name: string; ratio: number }) {
  const [src, setSrc] = useState<string>()
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    const cached = previews.has(name) ? name : loaded.get(name)
    setSrc(cached)
    setMissing(false)
    if (cached) return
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
