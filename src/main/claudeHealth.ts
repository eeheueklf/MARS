import type { ClaudeHealth } from '../shared/claude'

// 대화 기록을 제대로 읽고 있나 — Claude Code 가 기록 폴더·형식을 바꾸면 읽기는 조용히 빈 결과가 되므로 따로 알린다.
// 세는 건 claudeUsage.ts 가 하고, 여기는 판정만 하는 순수 함수 (test/ 에서 node 로 바로 시험).

// missing: 전에는 읽혔는데(쌓아 둔 사용량이 있는데) 기록 폴더나 .jsonl 이 없다
// unreadable: 기록은 있는데 MARS 가 아는 모양으로 읽히지 않는다

export type HealthCounts = {
  rootFound: boolean  // projects 폴더를 읽었나
  total: number       // 그 아래 .jsonl 수 (기간과 상관없이)
  stored: number      // 쌓아 둔 사용량의 날 수
  files: number       // 이번에 본(기간 안의) 기록 파일 수
  entries: number     // 그 파일들에서 읽은 사용량 항목 수
  noId: number        // 사용량이 있는데 message.id 가 없는 줄 수
  activity?: { replies: number; userLines: number }  // 활동을 모을 때만 — 응답 수, '"type":"user"' 로 골라 읽은 줄 수
}

// 오탐을 피하는 쪽으로 — 처음 쓰는 사용자, 최근에 안 쓴 사용자, 사람 글이 전부 걸러진 세션(Orca 작업 등)은 ok
export function judgeHealth(c: HealthCounts): ClaudeHealth['status'] {
  if (!c.rootFound || c.total === 0) return c.stored > 0 ? 'missing' : 'ok'
  if (c.files > 0 && c.entries === 0) return 'unreadable'           // usage·type·timestamp 모양이 바뀜
  if (c.noId * 2 > c.entries) return 'unreadable'                    // 중복을 가르는 키(message.id)가 없어짐
  if (c.activity && c.activity.replies > 0 && c.activity.userLines === 0) return 'unreadable'  // 줄을 적는 방식이 바뀜
  return 'ok'
}
