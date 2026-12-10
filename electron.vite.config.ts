import { resolve } from 'path'
import { readFileSync } from 'fs'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// 설정 화면 등에 표시할 앱 버전 — package.json 하나만 고치면 되도록
const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf-8')) as { version: string }

// 배포본 화면에만 CSP 를 넣는다 — 앱에 든 파일만 읽고 실행한다 (개발 중에는 vite 가 끼워 넣는 스크립트·웹소켓이 필요하다)
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'"
const cspPlugin = {
  name: 'mars-csp',
  apply: 'build' as const,
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' as const }],
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()]
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
        },
      },
    },
    plugins: [react(), cspPlugin]
  }
})
