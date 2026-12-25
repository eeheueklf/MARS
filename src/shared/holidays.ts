// 우리나라 공휴일 — 인터넷 없이 보이도록 표로 둔다.
// 날짜가 고정된 날은 FIXED, 해마다 달라지는 날(설날·추석·부처님오신날·대체공휴일·선거일·임시공휴일)은 MOVING.
// 임시공휴일이 새로 정해지면 그 해 줄에 'temporary' 로 더한다. 2028년부터는 지금 규정대로 미리 셈한 것이라,
// 새해 월력요항(천문연구원, 매년 6월쯤)이 나오면 견준다. 2031년부터는 선거일을 넣지 않았다

export type Holiday =
  | 'newYear' | 'seollal' | 'independence' | 'labor' | 'children' | 'buddha' | 'memorial' | 'constitution'
  | 'liberation' | 'chuseok' | 'foundation' | 'hangul' | 'christmas' | 'substitute' | 'election' | 'temporary'

// from: 공휴일이 된 해 (노동절과 제헌절은 2026년부터)
const FIXED: Record<string, { name: Holiday; from?: number }> = {
  '01-01': { name: 'newYear' },
  '03-01': { name: 'independence' },
  '05-01': { name: 'labor', from: 2026 },
  '05-05': { name: 'children' },
  '06-06': { name: 'memorial' },
  '07-17': { name: 'constitution', from: 2026 },
  '08-15': { name: 'liberation' },
  '10-03': { name: 'foundation' },
  '10-09': { name: 'hangul' },
  '12-25': { name: 'christmas' },
}

const FIRST_YEAR = 2020
const MOVING: Record<number, Record<string, Holiday>> = {
  2020: { '01-24': 'seollal', '01-25': 'seollal', '01-26': 'seollal', '01-27': 'substitute', '04-15': 'election', '04-30': 'buddha', '08-17': 'temporary', '09-30': 'chuseok', '10-01': 'chuseok', '10-02': 'chuseok' },
  2021: { '02-11': 'seollal', '02-12': 'seollal', '02-13': 'seollal', '05-19': 'buddha', '08-16': 'substitute', '09-20': 'chuseok', '09-21': 'chuseok', '09-22': 'chuseok', '10-04': 'substitute', '10-11': 'substitute' },
  2022: { '01-31': 'seollal', '02-01': 'seollal', '02-02': 'seollal', '03-09': 'election', '05-08': 'buddha', '06-01': 'election', '09-09': 'chuseok', '09-10': 'chuseok', '09-11': 'chuseok', '09-12': 'substitute', '10-10': 'substitute' },
  2023: { '01-21': 'seollal', '01-22': 'seollal', '01-23': 'seollal', '01-24': 'substitute', '05-27': 'buddha', '05-29': 'substitute', '09-28': 'chuseok', '09-29': 'chuseok', '09-30': 'chuseok', '10-02': 'temporary' },
  2024: { '02-09': 'seollal', '02-10': 'seollal', '02-11': 'seollal', '02-12': 'substitute', '04-10': 'election', '05-06': 'substitute', '05-15': 'buddha', '09-16': 'chuseok', '09-17': 'chuseok', '09-18': 'chuseok', '10-01': 'temporary' },
  2025: { '01-27': 'temporary', '01-28': 'seollal', '01-29': 'seollal', '01-30': 'seollal', '03-03': 'substitute', '05-05': 'buddha', '05-06': 'substitute', '06-03': 'election', '10-05': 'chuseok', '10-06': 'chuseok', '10-07': 'chuseok', '10-08': 'substitute' },
  2026: { '02-16': 'seollal', '02-17': 'seollal', '02-18': 'seollal', '03-02': 'substitute', '05-24': 'buddha', '05-25': 'substitute', '06-03': 'election', '08-17': 'substitute', '09-24': 'chuseok', '09-25': 'chuseok', '09-26': 'chuseok', '10-05': 'substitute' },
  2027: { '02-06': 'seollal', '02-07': 'seollal', '02-08': 'seollal', '02-09': 'substitute', '05-03': 'substitute', '05-13': 'buddha', '07-19': 'substitute', '08-16': 'substitute', '09-14': 'chuseok', '09-15': 'chuseok', '09-16': 'chuseok', '10-04': 'substitute', '10-11': 'substitute', '12-27': 'substitute' },
  2028: { '01-26': 'seollal', '01-27': 'seollal', '01-28': 'seollal', '04-12': 'election', '05-02': 'buddha', '10-02': 'chuseok', '10-03': 'chuseok', '10-04': 'chuseok', '10-05': 'substitute' },
  2029: { '02-12': 'seollal', '02-13': 'seollal', '02-14': 'seollal', '05-07': 'substitute', '05-20': 'buddha', '05-21': 'substitute', '09-21': 'chuseok', '09-22': 'chuseok', '09-23': 'chuseok', '09-24': 'substitute' },
  2030: { '02-02': 'seollal', '02-03': 'seollal', '02-04': 'seollal', '02-05': 'substitute', '03-27': 'election', '05-06': 'substitute', '05-09': 'buddha', '06-12': 'election', '09-11': 'chuseok', '09-12': 'chuseok', '09-13': 'chuseok' },
  2031: { '01-22': 'seollal', '01-23': 'seollal', '01-24': 'seollal', '03-03': 'substitute', '05-28': 'buddha', '09-30': 'chuseok', '10-01': 'chuseok', '10-02': 'chuseok' },
  2032: { '02-10': 'seollal', '02-11': 'seollal', '02-12': 'seollal', '05-03': 'substitute', '05-16': 'buddha', '05-17': 'substitute', '07-19': 'substitute', '08-16': 'substitute', '09-18': 'chuseok', '09-19': 'chuseok', '09-20': 'chuseok', '09-21': 'substitute', '10-04': 'substitute', '10-11': 'substitute', '12-27': 'substitute' },
  2033: { '01-30': 'seollal', '01-31': 'seollal', '02-01': 'seollal', '02-02': 'substitute', '05-02': 'substitute', '05-06': 'buddha', '07-18': 'substitute', '09-07': 'chuseok', '09-08': 'chuseok', '09-09': 'chuseok', '10-10': 'substitute', '12-26': 'substitute' },
  2034: { '02-18': 'seollal', '02-19': 'seollal', '02-20': 'seollal', '02-21': 'substitute', '05-25': 'buddha', '09-26': 'chuseok', '09-27': 'chuseok', '09-28': 'chuseok' },
  2035: { '02-07': 'seollal', '02-08': 'seollal', '02-09': 'seollal', '05-07': 'substitute', '05-15': 'buddha', '09-15': 'chuseok', '09-16': 'chuseok', '09-17': 'chuseok', '09-18': 'substitute' },
}
const LAST_YEAR = Math.max(...Object.keys(MOVING).map(Number))

// 그날의 공휴일들 (대개 하나, 2025-05-05 처럼 겹치면 둘). 표에 없는 해는 비운다 — 반만 보이면 틀린 달력이 된다
export function holidaysOn(date: string): Holiday[] {
  const year = Number(date.slice(0, 4))
  if (year < FIRST_YEAR || year > LAST_YEAR) return []
  const day = date.slice(5)
  const fixed = FIXED[day]
  const moving = MOVING[year][day]
  return [...(fixed && year >= (fixed.from ?? 0) ? [fixed.name] : []), ...(moving ? [moving] : [])]
}
