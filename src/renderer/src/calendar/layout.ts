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
}

// 아주 짧은 일정도 글자가 보일 만큼은 자리를 차지하므로, 겹침 판정에도 그 높이를 쓴다
export const MIN_VISUAL_MINUTES = 20

export function layoutDay(items: TimedItem[]): Placed[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end)
  const result: Placed[] = []

  let cluster: Placed[] = []
  let colEnds: number[] = []   // 열마다 마지막 일정이 (보이는 기준으로) 끝나는 시각
  let clusterEnd = -1

  const flush = () => {
    for (const p of cluster) p.cols = colEnds.length
    result.push(...cluster)
    cluster = []
    colEnds = []
  }

  for (const it of sorted) {
    const visualEnd = Math.max(it.end, it.start + MIN_VISUAL_MINUTES)
    if (it.start >= clusterEnd) flush()
    let col = colEnds.findIndex(e => e <= it.start)
    if (col < 0) {
      col = colEnds.length
      colEnds.push(visualEnd)
    } else {
      colEnds[col] = visualEnd
    }
    cluster.push({ ...it, col, cols: 0 })
    clusterEnd = Math.max(clusterEnd, visualEnd)
  }
  flush()
  return result
}
