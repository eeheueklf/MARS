import { MAX_PHOTOS } from '../../../shared/photos'

export type PhotoData = { photo: string; ratio: number; bytes: Uint8Array }

// 여러 번 끌어 놓아도 동시에 디코딩하는 원본은 두 장까지다.
let running = 0
const waiting: (() => void)[] = []
export async function photoJob<T>(work: () => Promise<T>, active: () => boolean): Promise<T> {
  if (running >= 2) await new Promise<void>(resume => waiting.push(resume))
  else running++
  try {
    if (!active()) throw new Error('board closed')
    return await work()
  } finally {
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}

export function photoCache(limit = 8 * 1024 * 1024) {
  const entries = new Map<string, string>()
  let size = 0
  return {
    get(name: string) {
      const value = entries.get(name)
      if (value) { entries.delete(name); entries.set(name, value) }
      return value
    },
    set(name: string, url: string) {
      size -= entries.get(name)?.length ?? 0
      entries.delete(name)
      if (url.length > limit) return
      entries.set(name, url)
      size += url.length
      while (size > limit || entries.size > MAX_PHOTOS) {
        const [key, value] = entries.entries().next().value!
        entries.delete(key)
        size -= value.length
      }
    },
  }
}

// 화면이 바뀌기 전에는 좌표만 정하고, 모든 변환이 끝난 뒤에만 파일과 판을 함께 등록한다.
export async function preparePhotos<T>(sources: T[], convert: (source: T) => Promise<PhotoData>, active: () => boolean) {
  const results = await Promise.allSettled(sources.map(source => photoJob(() => convert(source), active)))
  if (!active()) return null
  return results.flatMap(r => r.status === 'fulfilled' ? [r.value] : [])
}

export async function encodePhoto(source: Blob | HTMLImageElement): Promise<PhotoData> {
  const canvas = document.createElement('canvas')
  try {
    const image = await createImageBitmap(source)
    try {
      const k = Math.min(1, 900 / Math.max(image.width, image.height))
      canvas.width = Math.max(1, Math.round(image.width * k))
      canvas.height = Math.max(1, Math.round(image.height * k))
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    } finally { image.close() }
    const ratio = canvas.height / canvas.width
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/webp', 0.82))
    if (!blob) throw new Error('[board] photo encoding failed')
    return { photo: `${crypto.randomUUID()}.webp`, ratio, bytes: new Uint8Array(await blob.arrayBuffer()) }
  } finally { canvas.width = canvas.height = 0 }
}
