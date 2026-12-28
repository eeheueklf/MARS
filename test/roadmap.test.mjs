// 로드맵 시험 — `npm test`
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as board from '../src/renderer/src/calendar/board.ts'
import * as rm from '../src/renderer/src/calendar/roadmap.ts'
import { STRINGS } from '../src/shared/i18n.ts'

const START = '2027-01-04'
const change = (extra = {}) => ({ id: 'run', area: 'me', name: '5km', plan: { kind: 'change', from: 40, to: 30, unit: '분', until: '2027-06', hold: 1, ...extra } })
const sum = (extra = {}) => ({ id: 'read', area: 'money', name: '글 읽기', plan: { kind: 'sum', per: 10, unit: '편', until: '2027-06' }, ...extra })
const date = (extra = {}) => ({ id: 'meet', area: 'people', name: '모임', plan: { kind: 'date', nth: 3, dow: 6, until: '2027-12' }, ...extra })
const map = (goals, extra = {}) => ({ id: '2027', start: START, goals, ...extra })

test('숫자를 바꾸는 계단 — 익히는 달은 머물고 끝 달에 목표에 닿는다', () => {
  const s = rm.stairOf(change(), START)
  assert.deepEqual(s.steps.map(x => x.value), [40, 38, 36, 34, 32, 30])
  assert.deepEqual(s.steps.map(x => x.month), ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'])
  assert.equal(s.steps[0].hold, true)
  assert.equal(s.last, 25)  // 26번째 주는 가운데 날이 7월이다
  assert.deepEqual(s.check, { week: 6, value: 38.7 })
  assert.equal(s.weeks[26], null)
  // 직접 고친 달과 기준
  const own = rm.stairOf(change({ steps: { '2027-03': 37 }, check: 39.5 }), START)
  assert.deepEqual(own.steps.map(x => x.value), [40, 38, 37, 34, 32, 30])
  assert.equal(own.check.value, 39.5)
})

test('달마다 하는 계단 — 달 말마다 그만큼 오르고, 남은 달은 못 한 것으로 세지 않는다', () => {
  const g = sum({ plan: { kind: 'sum', per: 2, unit: '번', until: '2027-04', monthly: true } })
  const s = rm.stairOf(g, START)
  assert.deepEqual(s.steps.map(x => [x.month, x.value]), [['2027-01', 2], ['2027-02', 4], ['2027-03', 6], ['2027-04', 8]])
  assert.equal(s.total, 8)
  assert.deepEqual(s.check, { week: 6, value: 2 })
  const done = { ...g, log: [{ date: '2027-01-05', value: 1 }, { date: '2027-01-20', value: 1 }] }
  assert.equal(rm.valueOf(done, START), 2)
  assert.equal(rm.sumInMonth(done, START, 2), 1)
  assert.equal(rm.weekRate(done, START, 3), 1)
  assert.equal(rm.weekRate(done, START, 5), 0)
  assert.equal(rm.isHard(map([g]), 3), false)
  assert.equal(rm.isHard(map([g]), 9), true)
})

test('횟수를 쌓는 계단 — 따라잡는 주는 세지 않고 6주차 기준은 첫 분기의 3분의 1', () => {
  const s = rm.stairOf(sum(), START)
  assert.deepEqual(s.steps.map(x => [x.week, x.value]), [[6, 60], [13, 120], [25, 240]])
  assert.deepEqual(s.steps.map(x => x.month), [undefined, '2027-03', '2027-06'])
  assert.equal(s.total, 240)
  assert.equal(s.check.value, 40)
  assert.equal(s.weeks[13].value, s.weeks[12].value)
})

test('정한 날 — 셋째 토요일 열두 번, 목표가 시작하기 앞선 날은 뺀다', () => {
  const s = rm.stairOf(date(), START)
  assert.equal(s.total, 12)
  assert.deepEqual(s.steps.slice(0, 3).map(x => x.date), ['2027-01-16', '2027-02-20', '2027-03-20'])
  assert.equal(rm.stairOf(date({ from: '2027-01-18' }), START).steps[0].date, '2027-02-20')
})

test('한 해는 1월 1일부터 12월 31일까지 — 첫 주 앞의 며칠과 끝에 남는 며칠도 센다', () => {
  assert.equal(rm.firstStart(2027), '2027-01-03')  // 일요일에 시작하는 주
  assert.equal(rm.firstDay(START, 1), '2027-01-01')
  assert.equal(rm.lastDay(START, 52), '2027-12-31')
  assert.deepEqual(['2026-12-31', '2027-01-01', '2027-01-10', '2027-01-11', '2027-12-31', '2028-01-01'].map(d => rm.weekOf(START, d)), [0, 1, 1, 2, 52, 53])
  assert.equal(rm.valueOf(sum({ log: [{ date: '2027-01-01', value: 5 }] }), START), 5)
})

test('해 중간의 목표 — 고른 달의 첫 주부터 끝 달까지', () => {
  const from = rm.monthStart(START, '2027-03')
  assert.equal(from, '2027-03-01')
  assert.equal(rm.weekMonth(START, from), '2027-03')
  assert.equal(rm.monthStart(START, '2027-01'), '2027-01-01')
  const s = rm.stairOf(sum({ from }), START)
  assert.equal(s.first, 9)
  assert.equal(s.weeks[8], null)
  assert.equal(s.steps.at(-1).month, '2027-06')
  // 열두 달이 넘는 끝은 52주에서 멈춘다
  assert.equal(rm.stairOf(sum({ plan: { ...sum().plan, until: '2030-01' } }), START).last, 52)
})

test('해 중간에 시작한 다음 목표와 일찍 끝낸 목표', () => {
  const done = sum({ ended: '2027-03-10' })
  assert.equal(rm.stairOf(done, START).last, 10)
  const from = rm.nextStart([done], START)
  assert.equal(from, '2027-03-15')
  const next = sum({ id: 'b', from, plan: { ...sum().plan, until: '2027-12' } })
  assert.equal(rm.stairOf(next, START).first, 11)
  const m = map([next, done])
  assert.equal(rm.goalAt(m, 'money', 1).id, 'read')
  assert.equal(rm.goalAt(m, 'money', 11).id, 'b')
  assert.equal(rm.goalAt(m, 'me', 1), undefined)
  assert.equal(rm.nextStart([done, next], START), undefined)
})

test('주마다 적은 숫자를 더한다 — 한 주에 하나만 남기고, 비우면 뺀다', () => {
  const g = rm.setWeekMark(rm.setWeekMark(sum(), START, 1, '2027-01-08', 10), START, 2, '2027-01-12', 5)
  assert.equal(rm.valueOf(g, START), 15)
  assert.equal(rm.weekRate(g, START, 1), 1)
  assert.equal(rm.weekRate(g, START, 2), 0.5)
  assert.equal(rm.weekRate(g, START, 13), null)
  assert.equal(rm.shareOf(g, START), 15 / 240)
  const again = rm.setWeekMark(g, START, 1, '2027-01-10', 7)
  assert.equal(rm.valueOf(again, START), 12)
  assert.equal(rm.weekMark(again, START, 1), 7)
  assert.equal(rm.valueOf(rm.setWeekMark(again, START, 1, '2027-01-09', null), START), 5)
})

test('수치 목표는 주마다 한 만큼을 세지 않는다', () => {
  assert.equal(rm.weekRate(rm.setMark(change(), '2027-01-05', 35), START, 1), null)
})

test('줄이는 숫자와 정한 날의 진행', () => {
  const g = rm.setMark(change(), '2027-02-01', 35)
  assert.equal(rm.valueOf(g, START), 35)
  assert.equal(rm.shareOf(g, START), 0.5)
  assert.equal(rm.shareOf(rm.setMark(g, '2027-02-08', 45), START), 0)
  const d = rm.setMark(date(), '2027-01-16', 1)
  assert.equal(rm.valueOf(d, START), 1)
  assert.equal(rm.weekRate(d, START, 2), 1)
  assert.equal(rm.weekRate(d, START, 1), null)
})

test('두 주 잇달아 절반을 못 채우면 버거운 것으로 본다 — 가볍게 한 주는 빼고', () => {
  const m = map([sum()])
  assert.equal(rm.isHard(m, 1), false)
  assert.equal(rm.isHard(m, 2), true)
  assert.equal(rm.isHard(map([sum({ log: [{ date: '2027-01-12', value: 5 }] })]), 2), false)
  assert.equal(rm.isHard(rm.setLight(m, 2, 1), 2), false)
})

test('가볍게 하는 주는 잇달아 두 주까지', () => {
  const m = rm.setLight(map([]), 3, 1)
  assert.equal(rm.lightRoom(m, 4), 1)
  assert.equal(rm.lightRoom(rm.setLight(m, 4, 1), 5), 0)
  assert.equal(rm.lightRoom(m, 6), 2)
  assert.equal(rm.lightRoom(map([]), 52), 1)
  assert.equal(rm.setLight(m, 3, 0).light, undefined)
})

test('다음 해로 이어 가면 지금 숫자에서 시작하고 같은 이름으로 이어진다', () => {
  const g = rm.setMark(change(), '2027-06-20', 32)
  const next = rm.carried(g, START, 'new')
  assert.deepEqual(next.plan, { kind: 'change', from: 32, to: 30, unit: '분', until: '2028-06', hold: 0 })
  assert.equal(rm.linkOf(next), 'run')
  assert.equal(next.log, undefined)
  assert.equal(rm.canStartNext(map([]), '2027-12-26'), false)
  assert.equal(rm.canStartNext(map([]), '2027-12-27'), true)
})

test('처음 여는 해', () => {
  assert.equal(rm.openYear([], '2026-12-27'), 2027)
  assert.equal(rm.openYear([], '2027-03-02'), 2027)
  assert.equal(rm.openYear([map([sum()])], '2026-11-02'), 2027)
  assert.equal(rm.openYear([map([sum()])], '2028-01-02'), 2028)
})

test('시작일을 고르면 그날부터 52주를 세고 다음 해로 넘어간다', () => {
  const start = '2027-03-10'
  assert.deepEqual(['2027-03-09', '2027-03-10', '2027-03-16', '2027-03-17', '2028-03-07', '2028-03-08'].map(d => rm.weekOf(start, d)), [0, 1, 1, 2, 52, 53])
  assert.deepEqual([rm.firstDay(start, 1), rm.lastDay(start, 52)], ['2027-03-10', '2028-03-07'])
  assert.equal(rm.openYear([map([sum()], { start, picked: true })], '2028-02-01'), 2027)
  assert.equal(rm.openYear([map([sum()], { start, picked: true })], '2028-03-08'), 2028)
  // 시작일 앞의 정한 날은 세지 않는다 — 3월의 셋째 토요일은 20일, 첫째 토요일은 6일
  assert.equal(rm.stairOf(date(), start).steps[0].date, '2027-03-20')
  assert.equal(rm.stairOf(date({ from: '2027-01-04', plan: { ...date().plan, nth: 1 } }), start).steps[0].date, '2027-04-03')
})

test('시작일을 저장하고 되돌린다 — 고르지 않은 시작일은 1월 첫 주에 있어야 한다', () => {
  const picked = { ...map([]), ...rm.startFrom('2027-03-10') }
  assert.deepEqual(rm.withStart(picked), picked)
  assert.equal(rm.beginOf(picked), '2027-03-10')
  assert.equal(rm.beginOf({ ...map([]), ...rm.startFrom('2027-01-04') }), '2027-01-04')
  assert.equal(rm.beginOf(map([])), '2027-01-01')
  assert.deepEqual(rm.startFrom('2027-01-01'), { start: rm.firstStart(2027), picked: undefined })
  assert.equal(rm.withStart(map([], { start: '2027-03-10' })).start, rm.firstStart(2027))
})

test('시작일을 바꿔도 적은 숫자가 빠지지 않는다', () => {
  const log = [{ date: '2027-01-17', value: 3 }, { date: '2027-01-18', value: 4 }]
  const g = sum({ log })
  assert.equal(rm.valueOf(g, START), 7)
  assert.equal(rm.valueOf(g, '2027-01-13'), 7)  // 두 주에 적은 것이 한 주에 든다
  assert.equal(rm.weekMark(g, '2027-01-13', 1), 7)
  assert.deepEqual(rm.startRange(map([g])), { min: '2027-01-01', max: '2027-01-17' })
  assert.deepEqual(rm.startRange(map([])), { min: '2027-01-01', max: '2027-12-31' })
  assert.deepEqual(rm.startRange(map([], { notes: [{ date: '2027-01-01', helped: '-' }] })), { min: '2027-01-01', max: '2027-01-07' })
  const late = map([sum({ log: [{ date: '2027-04-01', value: 1 }, { date: '2028-02-01', value: 1 }] })], { start: '2027-03-10', picked: true })
  const { min, max } = rm.startRange(late)
  assert.equal(max, '2027-04-01')
  for (const day of [min, max]) assert.equal(rm.valueOf({ ...late.goals[0], plan: { ...sum().plan, until: '2028-12' } }, day), 2)
})

test('주차 이름', () => {
  assert.deepEqual([1, 2, 10, 11, 20, 21, 52].map(STRINGS.ko.roadmap.weekName), ['첫 번째 주', '두 번째 주', '열 번째 주', '열한 번째 주', '스무 번째 주', '스물한 번째 주', '쉰두 번째 주'])
})

test('빈 로드맵의 예시 — 갈래마다 하나, 해 중간이면 이번 주부터, 모두 갈 곳이 있다', () => {
  const names = { money: '저축', me: '달리기', people: '저녁' }
  const first = rm.exampleGoals(names, 300, '번', START, 1)
  assert.deepEqual(first.map(g => [g.area, g.name, g.plan.kind]), [['money', '저축', 'change'], ['me', '달리기', 'sum'], ['people', '저녁', 'date']])
  assert.ok(first.every(g => g.from === undefined && rm.stairOf(g, START).steps.length))
  assert.ok(rm.exampleGoals(names, 300, '번', START, 20).every(g => rm.stairOf(g, START).first === 20))
})

test('숫자 읽기', () => {
  assert.equal(rm.readNumber('1,200'), 1200)
  assert.equal(rm.readNumber('-3.5'), -3.5)
  assert.equal(rm.readNumber(' '), null)
  assert.equal(rm.readNumber('12kg'), undefined)
})

test('판 — 옮긴 적 없는 것은 처음 자리에, 옮기면 기록에 남는다', () => {
  const fresh = board.boardOf([], '2027', true)
  assert.deepEqual(fresh.map(t => t.id), ['2027:money', '2027:me', '2027:people'])
  const all = board.patchItem([], fresh[0], { x: 5 })
  assert.equal(all.length, 1)
  assert.equal(board.boardOf(all, '2027', true).find(t => t.area === 'money').x, 5)
  assert.equal(board.boardOf(all, '2027', true).length, 3)
  assert.deepEqual(board.boardOf(all, '2026', false), [])
})

test('판 — 끌어도 잃어버리지 않고, 거의 바로 서면 똑바로 선다. 아이콘은 돌지 않는다', () => {
  const t = { x: 100, y: 50, w: 200, turn: 3 }
  assert.deepEqual(board.movedTo(t, -900, -90), { x: -168, y: 0 })
  assert.equal(board.movedTo(t, 1900, 0).x, 968)
  assert.deepEqual(board.turned(t, 100, 1.5, -2), { x: 50, y: 25, w: 300, turn: 0 })
  assert.equal(board.turned(t, 100, 1, 180).turn, -177)
  assert.equal(board.turned({ ...t, turn: 0, area: 'me' }, 200, 1, 90).turn, 0)
  const spot = board.freeSpot([], 180, 120)
  assert.ok(spot.x >= 0 && spot.x + 180 <= board.BOARD_WIDTH)
})

test('입체 아이콘의 모양 — 고른 것이 없거나 모르는 모양이면 갈래의 것', () => {
  assert.equal(board.shapeOf({ area: 'me' }), 'drop')
  assert.equal(board.shapeOf({ area: 'me', shape: 'star' }), 'star')
  assert.equal(board.shapeOf({ area: 'people', shape: '없는 모양' }), 'duo')
})

test('전에 적은 이유와 막힐 때의 글 — 손글씨로 보이고, 적은 것이 없거나 떼면 보이지 않는다', () => {
  const note = (all, goals) => board.boardOf(all, '2027', true, goals).filter(board.isNote).map(t => t.text)
  assert.deepEqual(note([]), [])
  assert.deepEqual(note([], [sum({ why: '배우려고', when: '힘들면', then: '한 편' }), date({ why: '보고 싶어서' })]), ['배우려고\n보고 싶어서', '힘들면 → 한 편'])
  const old = sum({ why: '배우려고' })
  const [why] = board.boardOf([], '2027', true, [old]).filter(board.isNote)
  assert.deepEqual(note(board.patchItem([], why, { text: '내 이유' })), ['내 이유'])
  assert.deepEqual(note(board.patchItem([], why, { text: '' }), [old]), [])
})

test('연말 52주 계산은 계단과 실적 집계를 공유하고 편집 후 갱신한다', () => {
  const marks = Array.from({ length: 52 }, (_, i) => ({ date: rm.firstDay(START, i + 1), value: 1 }))
  for (const monthly of [false, true]) {
    let reads = 0
    const g = sum({ plan: { kind: 'sum', per: 10, monthly, until: '2027-12' } })
    Object.defineProperty(g, 'log', { get() { reads++; return marks } })
    const stair = rm.stairOf(g, START)
    for (let w = 1; w <= 52; w++) {
      assert.equal(rm.stairOf(g, START), stair)
      const own = marks.slice(0, w).filter(m => rm.weekMonth(START, m.date) === rm.weekMonth(START, marks[w - 1].date))
      assert.equal(rm.weekRate(g, START, w), rm.isRest(w) ? null : monthly ? own.length / 10 : 0.1)
    }
    assert.equal(reads, 1)
    const updated = rm.setWeekMark(g, START, 1, marks[0].date, 5)
    assert.equal(rm.weekRate(updated, START, 1), 0.5)
    assert.notEqual(rm.stairOf(g, '2027-01-03'), stair)
  }
})
