import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  if (mode === 'production') {
    const apiBase = (env.VITE_API_BASE_URL || '').trim()
    const authMode = (env.VITE_AUTH_MODE || '').trim()
    if (apiBase && /localhost|127\.0\.0\.1/i.test(apiBase)) {
      throw new Error(
        `Invalid production VITE_API_BASE_URL (${apiBase}): localhost URLs are not allowed in production builds.`,
      )
    }
    if (authMode === 'cognito' && (!env.VITE_COGNITO_DOMAIN || !env.VITE_COGNITO_CLIENT_ID)) {
      throw new Error(
        'Production Cognito builds require VITE_COGNITO_DOMAIN and VITE_COGNITO_CLIENT_ID.',
      )
    }
  }

  return {
    plugins: [react()],
  }
})
