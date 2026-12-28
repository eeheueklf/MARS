import { execFile } from 'child_process'
import type { GithubStatus } from '../shared/claude'
import { findProgram } from './gitSubject'
import type { GithubCommit, GithubPull } from './githubActivity'

// GitHub 에서 내가 연 PR 과 그 커밋 시각을 읽는다 — 'GitHub 활동도 제안'을 켰을 때만.
// 접속은 이 컴퓨터의 GitHub CLI(gh)가 자기 로그인으로 한다. MARS 는 토큰을 받지도 저장하지도 않는다.
// 읽은 것은 메모리에만 둔다. 읽기(GET)만 한다.

const TIMEOUT_MS = 20_000
const MAX_BUFFER = 32 * 1024 * 1024
const PER_PAGE = 100
const MAX_PAGES = 3   // PR 300개, PR 하나에 커밋 300개까지
const PARALLEL = 4

type Failure = 'no-cli' | 'signed-out' | 'failed'
export class GithubError extends Error {
  readonly status: Failure
  constructor(status: Failure) {
    super(status)
    this.status = status
  }
}
class Stopped extends Error {}

// gh api 한 번 — 종료 코드 4 는 로그인이 필요하다는 뜻
function ghGet(path: string, params: Record<string, string> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const gh = findProgram('gh', 'GitHub CLI')
    if (!gh) return reject(new GithubError('no-cli'))
    const args = ['api', '--hostname', 'github.com', '--method', 'GET', path]
    for (const [k, v] of Object.entries(params)) args.push('--raw-field', `${k}=${v}`)
    execFile(gh, args, {
      timeout: TIMEOUT_MS,
      windowsHide: true,
      maxBuffer: MAX_BUFFER,
      env: { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_DEBUG: '', NO_COLOR: '1' },
    }, (err, stdout, stderr) => {
      if (err) {
        const signedOut = (err as { code?: unknown }).code === 4 || /HTTP 401|gh auth login/.test(String(stderr))
        return reject(new GithubError(signedOut ? 'signed-out' : 'failed'))
      }
      try { resolve(JSON.parse(String(stdout))) } catch { reject(new GithubError('failed')) }
    })
  })
}
type Get = typeof ghGet

function toCommit(c: any): GithubCommit {
  return {
    sha: c.sha,
    t: Date.parse(c.commit?.author?.date),  // 쓴 시각 — 나중에 rebase 해도 그대로다
    login: c.author?.login ?? null,
    bot: c.author?.type === 'Bot',
    merge: (c.parents?.length ?? 0) > 1,
  }
}

async function pages(get: Get, path: string, params: Record<string, string>, items: (res: any) => any[]): Promise<any[]> {
  const out: any[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const list = items(await get(path, { ...params, per_page: String(PER_PAGE), page: String(page) }))
    out.push(...list)
    if (list.length < PER_PAGE) break
  }
  return out
}

type Cached = { updated: string; pull: GithubPull }

// on: 지금 읽어도 되나 — 요청할 때마다 묻는다. 끄면 하던 읽기도 멈추고 읽어 둔 것을 버린다
export function createGithub(on: () => boolean, get: Get = ghGet, changed?: (status: GithubStatus) => void) {
  let status: GithubStatus = { status: 'off', repos: [] }
  let cache = new Map<string, Cached>()  // PR 이 바뀌지 않았으면 커밋을 다시 읽지 않는다
  let pulls: GithubPull[] = []
  let fetched = { at: 0, since: Infinity }
  let running: { since: number; p: Promise<void> } | null = null
  let round = 0  // 껐다 바로 다시 켰을 때, 끄기 전에 시작한 읽기가 이어지지 않게

  const reset = (reason: GithubStatus['status']) => {
    cache.clear()
    pulls = []
    status = { status: reason, repos: [] }
    changed?.(status)
  }

  async function read(since: number, mine: number): Promise<void> {
    const ask: Get = (path, params) => {
      if (!on() || mine !== round) throw new Stopped()
      return get(path, params)
    }
    const login: string = (await ask('user')).login
    if (!on() || mine !== round) return
    if (!login) throw new GithubError('signed-out')
    if (status.login && status.login !== login) reset('off')
    const found = await pages(ask, 'search/issues', {
      q: `type:pr author:${login} updated:>=${new Date(since).toISOString().slice(0, 19)}Z`,
      sort: 'updated',
    }, r => r.items ?? [])

    const next = new Map<string, Cached>()
    const queue = [...found]
    let missed: GithubError | null = null
    const work = async () => {
      for (let pr = queue.shift(); pr; pr = queue.shift()) {
        const repo = String(pr.repository_url).split('/').slice(-2).join('/')
        const key = `${repo}#${pr.number}`
        const old = cache.get(key)
        let commits = old?.pull.commits
        if (!commits || old?.updated !== pr.updated_at) {
          try {
            commits = (await pages(ask, `repos/${repo}/pulls/${pr.number}/commits`, {}, r => r)).map(toCommit).filter(c => !isNaN(c.t))
          } catch (err) {
            // 저장소 하나를 못 읽어도(조직이 막아 둔 곳 등) 나머지는 읽는다. 전에 읽은 것이 있으면 그대로 두고 다음에 다시 읽는다
            if (!(err instanceof GithubError) || err.status !== 'failed') throw err
            missed = err
            if (old) next.set(key, old)
            continue
          }
        }
        const entry: Cached = {
          updated: pr.updated_at,
          pull: { repo, number: pr.number, title: String(pr.title ?? ''), createdMs: Date.parse(pr.created_at), commits },
        }
        next.set(key, entry)
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, work))
    if (missed && !next.size) throw missed
    if (!on() || mine !== round) return
    cache = next
    pulls = [...next.values()].map(c => c.pull)
    status = { status: 'ok', login, repos: [...new Set(pulls.map(p => p.repo))].sort() }
    changed?.(status)
  }

  return {
    // since(ms) 뒤로 바뀐 PR 을 읽어 둔다. maxAge 안에 읽었으면 다시 읽지 않는다. 실패해도 던지지 않고 status 에 남긴다
    async refresh(since: number, maxAge: number): Promise<void> {
      if (!on()) return
      if (running && running.since <= since) return running.p
      if (!running && fetched.since <= since && Date.now() - fetched.at < maxAge) return
      const mine = round
      const before = running?.p ?? Promise.resolve()
      const p: Promise<void> = before
        .then(() => read(since, mine))
        .catch(err => {
          if (err instanceof Stopped || !on() || mine !== round) return
          reset(err instanceof GithubError ? err.status : 'failed')
        })
        .finally(() => {
          if (mine === round) fetched = { at: Date.now(), since }
          if (running?.p === p) running = null
        })
      running = { since, p }
      return p
    },
    // 껐을 때 — 읽어 둔 것을 버린다
    clear(): void {
      round++
      running = null
      fetched = { at: 0, since: Infinity }
      reset('off')
    },
    pulls: (): GithubPull[] => pulls,
    status: (): GithubStatus => status,
  }
}
