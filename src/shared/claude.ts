// Claude Code 연동에서 main 이 만들어 화면으로 넘기는 것들의 모양 — 양쪽이 이 파일을 같이 본다.
// (main/claudeUsage.ts · claudeActivity.ts · ipc.ts 가 만들고, 화면의 달력이 그린다)

// 하루 토큰 사용량
export type DayUsage = {
  input: number
  output: number
  cacheWrite: number
  cacheRead: number
  messages: number                 // 응답(assistant 메시지) 수
  models: Record<string, number>   // 모델별 출력 토큰
}
export type UsageByDay = Record<string, DayUsage>  // 키: 로컬 날짜 'YYYY-MM-DD'

// 'Claude Code로 한 일 제안' — 대화 기록에서 찾은 작업 구간. 확정하면 완료된 시간 블록(할 일)이 된다
export type ActivityProposal = {
  id: string       // 구간 id (확정·무시 기록의 키)
  date: string     // 'YYYY-MM-DD'
  start: string    // 'HH:MM'
  end: string      // 'HH:MM'
  name: string     // 제목 — 아래 이름이 둘까지면 이어 붙인 것, 더 많으면 대표 이름 하나와 '외 N건'
  project: string  // 프로젝트(작업 폴더) 이름, 여럿이면 쉼표로
  // 세션마다 하나씩의 이름 (세션 제목·커밋 제목·처음 보낸 글에서 고른 것, 없으면 프로젝트 이름) 과 그 프로젝트
  // url: 그 일의 PR 주소 (GitHub 에서 찾은 것만)
  parts: { name: string; project: string; url?: string }[]
  estimated?: boolean  // GitHub 의 커밋·PR 시각으로 어림한 시간 (대화 기록에서 찾은 것이 아니다)
}

// GitHub 읽기가 되고 있나 — no-cli: GitHub CLI 가 없음, signed-out: 로그인하지 않음, failed: 접속 실패·한도 초과 등.
// login·repos: 어느 계정으로 어느 저장소의 PR 을 읽었나
export type GithubStatus = { status: 'off' | 'ok' | 'no-cli' | 'signed-out' | 'failed'; login?: string; repos: string[] }

// 지금 Claude Code 로 작업 중인 구간 — 보여 주기만 한다
export type LiveActivity = {
  project: string  // 프로젝트 이름 (여럿이면 글을 가장 많이 보낸 것 하나)
  date: string     // 시작한 날 'YYYY-MM-DD'
  start: string    // 'HH:MM'
  startMs: number
}

// 대화 기록을 제대로 읽고 있나 — missing: 기록 폴더가 없어짐, unreadable: 형식이 바뀜 (dir: 읽는 폴더)
export type ClaudeHealth = { status: 'ok' | 'missing' | 'unreadable'; dir: string }
