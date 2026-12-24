import type { ActivityProposal } from '../../../shared/claude'
import { addDays } from '../utils/date'

// 개발 모드(npm run dev)에서만 쓰는 예시 제안 — Claude Code 기록이 없어도 제안 화면을 볼 수 있게.
// 확정·무시는 파일에 기록하지 않고 앱을 켜 둔 동안만 기억한다 — 다시 켜면 다시 뜬다.
// 확정해도 완료 블록을 만들지 않는다 — 개발 모드도 진짜 기록 폴더를 쓰므로, 하지 않은 일이 기록에 남는다.
const SAMPLE_ID_PREFIX = 'sample:'
export const isSampleProposal = (id: string) => id.startsWith(SAMPLE_ID_PREFIX)

const handled = new Set<string>()
export const markSampleHandled = (id: string) => { handled.add(id) }

export function sampleProposals(today: string): ActivityProposal[] {
  const yesterday = addDays(today, -1)
  return ([
    // 이름 하나짜리 기본 모양
    {
      id: `${SAMPLE_ID_PREFIX}1`, date: today, start: '09:30', end: '10:40',
      name: '제안 패널을 일기 칸 위로', project: 'mars',
      parts: [{ name: '제안 패널을 일기 칸 위로', project: 'mars' }],
    },
    // 시간이 겹친 작업 둘 — 따로 나란히 놓인다. 뒤의 것에는 짧은 세션이 하나 붙어 있다
    {
      id: `${SAMPLE_ID_PREFIX}2`, date: today, start: '13:00', end: '14:40',
      name: '달력 아래 막대 정리', project: 'mars',
      parts: [{ name: '달력 아래 막대 정리', project: 'mars' }],
    },
    {
      id: `${SAMPLE_ID_PREFIX}5`, date: today, start: '13:50', end: '15:20',
      name: '블로그 글 초안 · 맞춤법 고치기', project: 'blog',
      parts: [{ name: '블로그 글 초안', project: 'blog' }, { name: '맞춤법 고치기', project: 'blog' }],
    },
    // 짧은 제안
    {
      id: `${SAMPLE_ID_PREFIX}3`, date: today, start: '16:00', end: '16:50',
      name: '제안 패널 다듬기', project: 'mars',
      parts: [{ name: '제안 패널 다듬기', project: 'mars' }],
    },
    // 이름이 프로젝트 이름뿐인 것 (봇과 나눈 대화 등), 다른 날 — 이전·다음 제안으로 건너가기
    {
      id: `${SAMPLE_ID_PREFIX}4`, date: yesterday, start: '21:00', end: '22:10',
      name: 'mars', project: 'mars',
      parts: [{ name: 'mars', project: 'mars' }],
    },
  ] satisfies ActivityProposal[]).filter(p => !handled.has(p.id))
}
