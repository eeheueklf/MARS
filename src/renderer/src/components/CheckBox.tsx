// 체크 칸 — 할 일 목록과 로드맵이 같이 쓴다. check-round 를 붙인 칸 안에 둔다
export function CheckBox({ checked, disabled, onChange }: { checked: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />
      <span className="check-round-box">
        <svg className="check-round-mark" viewBox="0 0 16 16" aria-hidden="true">
          <polyline points="4,8.5 7,11.5 12,5" pathLength={100} />
        </svg>
      </span>
    </>
  )
}
