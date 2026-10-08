import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth'
import { auth } from './firebase'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string
const CLIENT_SECRET = import.meta.env.VITE_GOOGLE_CLIENT_SECRET as string

function generateCodeVerifier(): string {
  const array = new Uint8Array(32)
  crypto.getRandomValues(array)
  return btoa(String.fromCharCode(...array))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=/g, '')
}

// state로 구분되는 로그인 세션 — 동시/재시도 로그인 시 서로 덮어쓰지 않음
interface PendingSession {
  codeVerifier: string
  redirectUri: string
}
const pendingSessions = new Map<string, PendingSession>()

export async function startGoogleLogin(): Promise<void> {
  const codeVerifier = generateCodeVerifier()
  const codeChallenge = await generateCodeChallenge(codeVerifier)
  const state = generateCodeVerifier()

  const port = await window.api.startGoogleAuthServer()
  const redirectUri = `http://127.0.0.1:${port}`
  pendingSessions.set(state, { codeVerifier, redirectUri })

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    state,
  })

  await window.api.openExternalUrl(`https://accounts.google.com/o/oauth2/v2/auth?${params}`)
}

export async function handleAuthCallback(code: string, state: string): Promise<void> {
  const session = pendingSessions.get(state)
  if (!session) throw new Error('No matching auth session')
  pendingSessions.delete(state)

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      redirect_uri: session.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: session.codeVerifier,
    }),
  })

  const tokens = await res.json()

  if (!tokens.id_token) throw new Error('Token exchange failed')

  const credential = GoogleAuthProvider.credential(tokens.id_token, tokens.access_token)
  await signInWithCredential(auth, credential)
}
