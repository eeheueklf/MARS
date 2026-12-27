import type { Todo } from '../types/todo'
import { L } from '../i18n'
import { worksIn } from './model'

// 돌아보기의 '한 일 복사' — 끝낸 일을 프로젝트별로 묶은 마크다운 (React 없이 test/ 에서 바로 시험)

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

// PR 주소면 '#12' 로 짧게 건다
function workLine({ name, url }: { name: string; url?: string }): string {
  if (!url) return `- ${oneLine(name)}`
  const number = /\/pull\/(\d+)$/.exec(url)?.[1]
  return `- ${oneLine(name)} (${number ? `[#${number}](${url})` : url})`
}

// 이 날들(from ~ to)에 끝낸 일. period: 제목에 적을 기간. projects: 프로젝트별 시간 (minutesByProject) — 이 순서대로 적는다.
// 확정한 코딩 작업은 프로젝트 아래에, 나머지 끝낸 할 일은 맨 뒤에 모은다. 같은 줄은 한 번만.
// 일정, 하위 할 일은 뺀다. 반복 할 일은 한 날의 것(todoOps 의 repeatDays)으로 들어온다. 끝낸 일이 없으면 빈 글
export function doneSummary(todos: Todo[], from: string, to: string, period: string, projects: { project: string; minutes: number }[]): string {
  const done = todos
    .filter(t => t.kind !== 'event' && t.done && t.date && t.date >= from && t.date <= to && !t.repeat && !t.parentId)
    .sort((a, b) => (a.date! + (a.start ?? '')).localeCompare(b.date! + (b.start ?? '')))

  const lines = new Map<string, Set<string>>(projects.map(p => [p.project, new Set()]))
  const others = new Set<string>()
  for (const t of done) {
    if (!t.work?.length) {
      if (t.text.trim()) others.add(`- ${oneLine(t.text)}`)
      continue
    }
    for (const w of worksIn(t)) {
      if (!lines.has(w.project)) lines.set(w.project, new Set())
      lines.get(w.project)!.add(workLine(w))
    }
  }

  const sections = [...lines].filter(([, works]) => works.size).map(([project, works]) => {
    const minutes = projects.find(p => p.project === project)?.minutes
    return [`### ${project}${minutes ? ` (${L.date.duration(minutes)})` : ''}`, '', ...works].join('\n')
  })
  if (others.size) sections.push([`### ${L.review.otherDone}`, '', ...others].join('\n'))
  if (!sections.length) return ''

  return [`## ${L.review.copyTitle(period)}`, ...sections].join('\n\n') + '\n'
}
