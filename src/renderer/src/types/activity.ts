// 'Claude Code로 한 일 제안' — main/ipc.ts 의 loadProposals 가 넘겨 주는 모양.
// Claude Code 대화 기록에서 찾은 작업 구간. 확정하면 완료된 시간 블록(할 일)이 된다.
export interface ActivityProposal {
  id: string       // 구간 id (확정·무시 기록의 키)
  date: string     // 'YYYY-MM-DD'
  start: string    // 'HH:MM'
  end: string      // 'HH:MM'
  name: string     // 요약한 이름 (요약을 못 받았으면 프로젝트 이름)
  project: string  // 프로젝트(작업 폴더) 이름
}

// 시간표에 같이 그릴 때 쓰는 임시 할 일 id 의 머리
export const PROPOSAL_ID_PREFIX = '__proposal__:'
