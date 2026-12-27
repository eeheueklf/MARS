// 선 아이콘 — 굵기 1.5px, 끝이 둥근 선 하나로 그린다 (글자 기호는 글꼴마다 모양과 자리가 달라서 쓰지 않는다)
const PATHS = {
  left: 'M9.75 4 5.75 8l4 4',
  right: 'M6.25 4l4 4-4 4',
  down: 'M4 6.25l4 4 4-4',
  list: 'M6 4.5h7M6 8h7M6 11.5h7M3 4.5h.01M3 8h.01M3 11.5h.01',
  search: 'M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0M10.2 10.2l3.3 3.3',
  chart: 'M3.5 13V8.5M8 13V3.5M12.5 13V6',
  flag: 'M4 14V2.5M4 3h8.5l-2.25 2.75L12.5 8.5H4',
  check: 'M3.5 8.5l3 3 6-7',
  close: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
  folder: 'M2 4.5c0-.6.4-1 1-1h3.2l1.3 1.5H13c.6 0 1 .4 1 1v5.5c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1z',
  widen: 'M9.5 3H13v3.5M13 3 9.2 6.8M6.5 13H3V9.5M3 13l3.8-3.8',
  shrink: 'M12.8 6.8H9.2V3.2M9.2 6.8 13 3M3.2 9.2h3.6v3.6M6.8 9.2 3 13',
  plus: 'M8 3.5v9M3.5 8h9',
  refresh: 'M12.9 8a4.9 4.9 0 1 1-1.45-3.5M12.9 2.6v2.6h-2.6',
  repeat: 'M3.5 7V6a2 2 0 0 1 2-2h6.5M10.2 2.2 12 4l-1.8 1.8M12.5 9v1a2 2 0 0 1-2 2H4M5.8 13.8 4 12l1.8-1.8',
  pencil: 'M3.5 12.5l.6-2.6 6.2-6.2a1.4 1.4 0 0 1 2 2L6.1 11.9z',
  pin: 'M5 2.5h6M6.25 2.5v4L4.5 9.25h7L9.75 6.5v-4M8 9.25v4.25',
  filter: 'M2.5 4h11M4.75 8h6.5M6.75 12h2.5',
  trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.8 7v3.5M9.2 7v3.5',
  // 설정 — 톱니 대신 조절 막대 두 줄 (16px 에서도 뭉치지 않는다)
  settings: 'M2.5 5h5.2M11.3 5h2.2M2.5 11h2.2M8.3 11h5.2M11.3 5a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0M8.3 11a1.8 1.8 0 1 1-3.6 0 1.8 1.8 0 0 1 3.6 0',
}

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
