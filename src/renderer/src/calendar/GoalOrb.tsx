import { useEffect, useRef } from 'react'
import { AREAS, SHAPES, type Area, type Shape } from '../types/goal'
import { FRAGMENT, VERTEX } from './orbShader'

const PX = 420          // 그림의 폭 — 화면에는 이보다 작게 놓여 화면 배율이 커도 또렷하다
const PICTURE_PX = 128  // 모양을 고르는 창의 그림
const FRAME_MS = 32     // 1초에 서른 번
const FILL = 0.06       // 한 번 그릴 때마다 찬 만큼이 따라가는 정도
const UNIFORMS = ['T', 'L', 'K', 'C', 'H', 'M', 'R', 'N'] as const
const DARK = matchMedia('(prefers-color-scheme: dark)')

type Uniforms = Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>

// 그릴 준비 — WebGL 이 없으면 null
function setUp(canvas: HTMLCanvasElement, area: Area, preserveDrawingBuffer = false): { gl: WebGLRenderingContext; u: Uniforms } | null {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer })
  if (!gl) return null
  const made = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(made, shader)
  }
  gl.linkProgram(made)
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return null
  gl.useProgram(made)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const at = gl.getAttribLocation(made, 'a')
  gl.enableVertexAttribArray(at)
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
  const u = Object.fromEntries(UNIFORMS.map(n => [n, gl.getUniformLocation(made, n)])) as Uniforms
  gl.uniform1f(u.C, AREAS.indexOf(area))
  gl.uniform1f(u.R, canvas.width)
  gl.uniform1f(u.N, Number(DARK.matches))
  return { gl, u }
}

// 모양을 고르는 창의 그림들 — 멈춘 그림이라 캔버스 하나로 차례로 그린다. WebGL 이 없으면 빈 목록
export function shapePictures(area: Area): string[] {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = PICTURE_PX
  const ready = setUp(canvas, area, true)
  if (!ready) return []
  const { gl, u } = ready
  gl.uniform1f(u.T, 1)
  gl.uniform1f(u.L, 0.4)
  const pictures = SHAPES.map((_, i) => {
    gl.uniform1f(u.K, i)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return canvas.toDataURL()
  })
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return pictures
}

// 목표의 입체 아이콘 — 이룬 만큼(share) 빛이 찬다. hit 가 바뀌면 한 번 출렁인다.
// 화면에 보일 때만 움직이고, 움직임을 줄이도록 설정한 PC 에서는 멈춘 그림 하나만 그린다. WebGL 이 없으면 색을 채운 원으로
export function GoalOrb({ area, shape, share, hit }: { area: Area; shape: Shape; share: number; hit: number }) {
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
    const ready = setUp(canvas, area)
    if (!ready) {
      canvas.classList.add('flat')
      return
    }
    const { gl, u } = ready
    gl.uniform1f(u.K, SHAPES.indexOf(shape))

    let level = now.current.share
    let mouse = 0
    const draw = (seconds: number) => {
      gl.uniform1f(u.T, seconds)
      gl.uniform1f(u.L, level)
      gl.uniform1f(u.H, now.current.hit)
      gl.uniform2f(u.M, mouse, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const onTheme = () => {
      gl.uniform1f(u.N, Number(DARK.matches))
      redraw.current()
    }
    DARK.addEventListener('change', onTheme)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      redraw.current = () => { level = now.current.share; now.current.hit = 0; draw(1) }
      redraw.current()
      return () => {
        redraw.current = () => {}
        DARK.removeEventListener('change', onTheme)
      }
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
      DARK.removeEventListener('change', onTheme)
      window.removeEventListener('pointermove', onMove)
    }
  }, [area, shape])

  return <canvas ref={ref} className="rm-orb" width={PX} height={PX} style={{ '--share': `${share * 100}%` } as React.CSSProperties} />
}
