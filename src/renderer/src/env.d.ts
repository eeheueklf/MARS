/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID: string
  readonly VITE_GOOGLE_CLIENT_SECRET: string
}

// electron.vite.config.ts 의 define 으로 빌드 시 package.json 버전이 들어간다
declare const __APP_VERSION__: string
