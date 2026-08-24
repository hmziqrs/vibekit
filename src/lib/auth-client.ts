import { env } from '$env/dynamic/public'
import { passkeyClient } from '@better-auth/passkey/client'
import { twoFactorClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/svelte'

export const authClient = createAuthClient({
  // Unset baseURL = current origin, which is always correct here — the app
  // serves /api/auth/* itself. A hardcoded localhost:5173 broke auth on any
  // other dev port (vite falls back to 5174+ when 5173 is taken, and CSP
  // blocked the cross-origin calls). Set PUBLIC_BETTER_AUTH_URL only when
  // auth is hosted on a different domain.
  baseURL: env.PUBLIC_BETTER_AUTH_URL || undefined,
  plugins: [
    passkeyClient(),
    twoFactorClient({
      twoFactorPage: '/two-factor',
    }),
  ],
})

export const { signIn, signUp, signOut, useSession } = authClient
