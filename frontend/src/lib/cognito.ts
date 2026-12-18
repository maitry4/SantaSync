const COGNITO_DOMAIN = (import.meta.env.VITE_COGNITO_DOMAIN || '').trim().replace(/^https?:\/\//, '').replace(/\/$/, '')
const COGNITO_CLIENT_ID = (import.meta.env.VITE_COGNITO_CLIENT_ID || '').trim()
const COGNITO_REDIRECT_URI = (import.meta.env.VITE_COGNITO_REDIRECT_URI || '').trim()
const COGNITO_LOGOUT_URI = (import.meta.env.VITE_COGNITO_LOGOUT_URI || '').trim()

const PKCE_STORAGE_KEY = 'santasync_cognito_pkce'

interface StoredPkceState {
  state: string
  codeVerifier: string
  returnTo?: string
}

export function isCognitoConfigured(): boolean {
  return Boolean(COGNITO_DOMAIN && COGNITO_CLIENT_ID)
}

export function getRedirectUri(): string {
  return COGNITO_REDIRECT_URI || `${window.location.origin}/auth/callback`
}

export function getLogoutUri(): string {
  return COGNITO_LOGOUT_URI || `${window.location.origin}/login`
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function generateRandomString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength)
  window.crypto.getRandomValues(bytes)
  return base64UrlEncode(bytes)
}

async function computeCodeChallenge(codeVerifier: string): Promise<string> {
  const data = new TextEncoder().encode(codeVerifier)
  const digest = await window.crypto.subtle.digest('SHA-256', data)
  return base64UrlEncode(new Uint8Array(digest))
}

export async function startCognitoGoogleLogin(returnTo?: string): Promise<void> {
  if (!isCognitoConfigured()) {
    throw new Error(
      'Cognito authentication is not configured. Set VITE_COGNITO_DOMAIN and VITE_COGNITO_CLIENT_ID.',
    )
  }

  const state = generateRandomString(24)
  const codeVerifier = generateRandomString(48)
  const codeChallenge = await computeCodeChallenge(codeVerifier)

  const stored: StoredPkceState = { state, codeVerifier, returnTo }
  sessionStorage.setItem(PKCE_STORAGE_KEY, JSON.stringify(stored))

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: COGNITO_CLIENT_ID,
    redirect_uri: getRedirectUri(),
    identity_provider: 'Google',
    scope: 'openid email profile',
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    state,
  })

  window.location.assign(`https://${COGNITO_DOMAIN}/oauth2/authorize?${params.toString()}`)
}

export async function completeCognitoCallback(search: string): Promise<{
  token: string
  returnTo?: string
}> {
  if (!isCognitoConfigured()) {
    throw new Error('Cognito authentication is not configured.')
  }

  const params = new URLSearchParams(search)
  const errorParam = params.get('error')
  const errorDesc = params.get('error_description')
  if (errorParam) {
    throw new Error(errorDesc || `Sign-in failed (${errorParam}).`)
  }

  const code = params.get('code')
  const state = params.get('state')
  if (!code || !state) {
    throw new Error('Missing authorization code or state from Cognito callback.')
  }

  const rawStored = sessionStorage.getItem(PKCE_STORAGE_KEY)
  sessionStorage.removeItem(PKCE_STORAGE_KEY)
  if (!rawStored) {
    throw new Error('Sign-in session expired or was started in another tab. Please try again.')
  }

  let stored: StoredPkceState
  try {
    stored = JSON.parse(rawStored) as StoredPkceState
  } catch {
    throw new Error('Invalid PKCE session state. Please sign in again.')
  }

  if (stored.state !== state) {
    throw new Error('OAuth state mismatch. Please sign in again.')
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: COGNITO_CLIENT_ID,
    code,
    redirect_uri: getRedirectUri(),
    code_verifier: stored.codeVerifier,
  })

  const tokenResp = await fetch(`https://${COGNITO_DOMAIN}/oauth2/token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  })

  if (!tokenResp.ok) {
    throw new Error('Failed to exchange authorization code with Cognito.')
  }

  const tokens = (await tokenResp.json()) as {
    id_token?: string
    access_token?: string
  }
  const token = tokens.id_token || tokens.access_token
  if (!token) {
    throw new Error('Cognito did not return a valid identity or access token.')
  }

  return { token, returnTo: stored.returnTo }
}

export function buildCognitoLogoutUrl(): string | null {
  if (!isCognitoConfigured()) return null
  const params = new URLSearchParams({
    client_id: COGNITO_CLIENT_ID,
    logout_uri: getLogoutUri(),
  })
  return `https://${COGNITO_DOMAIN}/logout?${params.toString()}`
}
