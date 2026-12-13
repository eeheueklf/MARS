// 시간표에서 겹치는 일정을 나란히 배치한다.
// 서로 겹치는 일정끼리 한 묶음으로 보고, 묶음 안에서 비어 있는 가장 왼쪽 열에 넣는다.
// 묶음의 열 개수(cols)만큼 폭을 나눠 쓴다.

export interface TimedItem {
  id: string
  start: number // 분 (0–1440)
  end: number   // 분, start 보다 큼
}

export interface Placed extends TimedItem {
  col: number
  cols: number
  visualEnd: number // 그릴 때의 끝 시각 — 짧은 일정은 실제 끝보다 늦다
}

// 아주 짧은 일정도 글자가 보일 만큼은 자리를 차지한다.
// 뒤가 비어 있으면 MIN_VISUAL_MINUTES 까지 넉넉히 그리고, 바로 이어지는 일정이 있으면
// 시간표 한 칸(MIN_SLOT_MINUTES)만 차지해 그 일정과 겹친 것으로 치지 않는다.
export const MIN_VISUAL_MINUTES = 20
const MIN_SLOT_MINUTES = 15

export const slotEnd = (it: Pick<TimedItem, 'start' | 'end'>) => Math.max(it.end, it.start + MIN_SLOT_MINUTES)

export function layoutDay(items: TimedItem[]): Placed[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end)
  const result: Placed[] = []

  let cluster: Placed[] = []
  let colEnds: number[] = []   // 열마다 마지막 일정이 (자리 기준으로) 끝나는 시각
  let clusterEnd = -1

  const flush = () => {
    for (const p of cluster) p.cols = colEnds.length
    result.push(...cluster)
    cluster = []
    colEnds = []
  }

  sorted.forEach((it, i) => {
    const end = slotEnd(it)
    if (it.start >= clusterEnd) flush()
    let col = colEnds.findIndex(e => e <= it.start)
    if (col < 0) {
      col = colEnds.length
      colEnds.push(end)
    } else {
      colEnds[col] = end
    }
    // 겹치지 않는 다음 일정이 시작하기 전까지만 늘려 그린다
    const next = sorted.slice(i + 1).find(n => n.start >= end)
    const visualEnd = Math.max(end, Math.min(it.start + MIN_VISUAL_MINUTES, next?.start ?? Infinity))
    cluster.push({ ...it, col, cols: 0, visualEnd })
    clusterEnd = Math.max(clusterEnd, end)
  })
  flush()
  return result
}
