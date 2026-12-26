// 켜고 끄는 스위치 — 설정과 목표 고르기가 같이 쓴다
export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="cal-switch">
      <input type="checkbox" role="switch" checked={checked} onChange={e => onChange(e.target.checked)} aria-label={label} />
      <span />
    </label>
  )
}
