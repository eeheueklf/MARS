import { useEffect, useRef } from 'react'
import { AREAS, type Area } from '../types/goal'
import { FRAGMENT, VERTEX } from './orbShader'

const PX = 420          // 그림의 폭 — 화면에는 이보다 작게 놓여 화면 배율이 커도 또렷하다
const FRAME_MS = 32     // 1초에 서른 번
const FILL = 0.06       // 한 번 그릴 때마다 찬 만큼이 따라가는 정도
const UNIFORMS = ['T', 'L', 'K', 'H', 'M', 'R'] as const

function program(gl: WebGLRenderingContext): WebGLProgram | null {
  const made = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(made, shader)
  }
  gl.linkProgram(made)
  return gl.getProgramParameter(made, gl.LINK_STATUS) ? made : null
}

// 목표의 입체 아이콘 — 이룬 만큼(share) 빛이 찬다. hit 가 바뀌면 한 번 출렁인다.
// 화면에 보일 때만 움직이고, 움직임을 줄이도록 설정한 PC 에서는 멈춘 그림 하나만 그린다. WebGL 이 없으면 색을 채운 원으로
export function GoalOrb({ area, share, hit }: { area: Area; share: number; hit: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const now = useRef({ share, hit: 0 })
  const redraw = useRef(() => {})
  useEffect(() => {
    now.current.share = share
    redraw.current()
  }, [share])
  useEffect(() => { if (hit) now.current.hit = 1 }, [hit])

  useEffect(() => {
    const canvas = ref.current!
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true })
    const made = gl && program(gl)
    if (!gl || !made) {
      canvas.classList.add('flat')
      return
    }
    gl.useProgram(made)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const at = gl.getAttribLocation(made, 'a')
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
    const u = Object.fromEntries(UNIFORMS.map(n => [n, gl.getUniformLocation(made, n)]))
    gl.uniform1f(u.K, AREAS.indexOf(area))
    gl.uniform1f(u.R, PX)

    let level = now.current.share
    let mouse = 0
    const draw = (seconds: number) => {
      gl.uniform1f(u.T, seconds)
      gl.uniform1f(u.L, level)
      gl.uniform1f(u.H, now.current.hit)
      gl.uniform2f(u.M, mouse, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      redraw.current = () => { level = now.current.share; now.current.hit = 0; draw(1) }
      redraw.current()
      return () => { redraw.current = () => {} }
    }

    let frame = 0
    let last = 0
    const loop = (ms: number) => {
      frame = requestAnimationFrame(loop)
      if (ms - last < FRAME_MS) return
      last = ms
      level += (now.current.share - level) * FILL
      now.current.hit *= 0.92
      draw(ms / 1000)
    }
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame)
      if (e.isIntersecting) frame = requestAnimationFrame(loop)
    })
    seen.observe(canvas)
    const onMove = (e: PointerEvent) => { mouse = e.clientX / innerWidth - 0.5 }
    window.addEventListener('pointermove', onMove)
    return () => {
      cancelAnimationFrame(frame)
      seen.disconnect()
      window.removeEventListener('pointermove', onMove)
    }
  }, [area])

  return <canvas ref={ref} className="rm-orb" width={PX} height={PX} style={{ '--share': `${share * 100}%` } as React.CSSProperties} />
}
