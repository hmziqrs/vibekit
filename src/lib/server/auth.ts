import { getRequestEvent } from '$app/server'
import { env } from '$env/dynamic/private'
import { createLogger } from '$lib/server/logger'
import { passkey } from '@better-auth/passkey'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'

declare const __ADAPTER__: string
import { betterAuth } from 'better-auth/minimal'
import { twoFactor } from 'better-auth/plugins'
import { sveltekitCookies } from 'better-auth/svelte-kit'
import { uuidv7 } from 'uuidv7'

import type { EmailService } from './email/index'
import type { AppDb, DrizzleDb } from './services/types'

const logger = createLogger('auth')

let _emailService: EmailService | null = null

export function setEmailService(service: EmailService): void {
  _emailService = service
}

export function getEmailService(): EmailService | null {
  return _emailService
}

export const authConfig = {
  account: {
    accountLinking: {
      allowDifferentEmails: false,
      enabled: true,
      trustedProviders: ['google', 'github', 'email-password'] as const,
    },
    encryptOAuthTokens: true,
  },
  advanced: {
    // CSRF protection is enabled by default (disableCSRFCheck: false,
    // DisableOriginCheck: false). Better Auth validates the Origin header
    // Against baseURL for all mutation requests.
    database: {
      generateId: () => uuidv7(),
    },
    // Cookie security — Better Auth auto-detects HTTPS for Secure flag
    defaultCookieAttributes: {
      httpOnly: true,
      path: '/',
      sameSite: 'lax' as const,
    },
  },
  // May be undefined at module scope (adapter-cloudflare dynamic env is only
  // Populated inside a request) — better-auth then infers from the request
  baseURL: env.ORIGIN || undefined,
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    sendResetPassword: async ({ url, user }) => {
      if (_emailService) {
        await _emailService.sendPasswordReset(user.email, url, user.name ?? undefined)
      } else {
        logger.info('Password reset URL (no email service)', { email: user.email, url })
      }
    },
  },
  emailVerification: {
    sendVerificationEmail: async ({ url, user }) => {
      if (_emailService) {
        await _emailService.sendEmailVerification(user.email, url, user.name ?? undefined)
      } else {
        logger.info('Email verification URL (no email service)', { email: user.email, url })
      }
    },
  },
  rateLimit: {
    customRules: {
      '/forget-password': { max: 3, window: 600 },
      '/reset-password': { max: 5, window: 600 },
      '/sign-in/email': { max: 5, window: 60 },
      '/sign-up/email': { max: 3, window: 60 },
    },
    // `typeof` guard keeps this loadable outside Vite (better-auth CLI loads
    // This config via jiti, where the __ADAPTER__ define doesn't exist)
    enabled: !process.env.VITEST && typeof __ADAPTER__ !== 'undefined' && __ADAPTER__ !== 'node',
    max: 20,
    storage: 'database' as const,
    window: 60,
  },
  // Fallback for contexts where dynamic env is empty (SvelteKit postbuild
  // Analyse, CLI schema gen via jiti). Real deployments must set
  // BETTER_AUTH_SECRET — per-request instances read the real value.
  secret: env.BETTER_AUTH_SECRET || 'vibekit-non-production-placeholder',
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days — forces re-auth periodically
    updateAge: 60 * 60 * 24, // Refresh session every 24 hours
  },
  socialProviders: {
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
            prompt: 'select_account' as const,
          },
        }
      : {}),
    ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      ? {
          github: {
            clientId: env.GITHUB_CLIENT_ID,
            clientSecret: env.GITHUB_CLIENT_SECRET,
          },
        }
      : {}),
  },
  user: {
    additionalFields: {
      banExpiresAt: {
        input: false,
        required: false,
        type: 'date',
      },
      banReason: {
        input: false,
        required: false,
        type: 'string',
      },
      bio: {
        input: true,
        required: false,
        type: 'string',
      },
      deletedAt: {
        input: false,
        required: false,
        type: 'date',
      },
      displayName: {
        input: true,
        required: false,
        type: 'string',
      },
      lastLoginAt: {
        input: false,
        required: false,
        type: 'date',
      },
      onboardingCompleted: {
        input: false,
        required: false,
        type: 'boolean',
      },
      onboardingStep: {
        input: false,
        required: false,
        type: 'number',
      },
      profileSlug: {
        input: false,
        required: false,
        type: 'string',
      },
      role: {
        defaultValue: 'user',
        input: false,
        required: false,
        type: ['user', 'admin'],
      },
      status: {
        defaultValue: 'active',
        input: false,
        required: false,
        type: ['active', 'suspended', 'deactivated'],
      },
      timezone: {
        input: true,
        required: false,
        type: 'string',
      },
    },
  },
} satisfies Omit<Parameters<typeof betterAuth>[0], 'database' | 'plugins'>

export const createAuth = (db: AppDb) =>
  betterAuth({
    ...authConfig,
    database: drizzleAdapter(db, { provider: 'sqlite' }),
    databaseHooks: {
      user: {
        create: {
          after: async (u) => {
            const { indexUser } = await import('./search/indexer')
            await indexUser(db as DrizzleDb, u.id).catch((error) =>
              logger.error('Failed to index new user', { error, userId: u.id })
            )

            // Ban evasion detection — flag suspicious registrations
            if (u.email) {
              try {
                const { detectBanEvasion } = await import('./security/ban-evasion')
                let requestIp = ''
                try {
                  const event = getRequestEvent()
                  requestIp = event.request.headers.get('cf-connecting-ip') ?? ''
                } catch {
                  // Not in request context (e.g. build)
                }
                const result = await detectBanEvasion(db as DrizzleDb, u.email, requestIp)
                if (result.flagged) {
                  const { writeAuditLog } = await import('./audit')
                  await writeAuditLog(db, {
                    action: 'user.ban_evasion_detected',
                    entityId: u.id,
                    entityType: 'user',
                    metadata: {
                      email: u.email,
                      matches: result.matches,
                    },
                    userId: u.id,
                  }).catch(() => {})
                }
              } catch (error) {
                logger.error('Ban evasion detection failed', { error, userId: u.id })
              }
            }
          },
        },
      },
    },
    plugins: [
      passkey({
        // Env.ORIGIN is unavailable outside a request context (build analyse,
        // CLI schema gen) — passkey falls back to its 'localhost' default
        origin: env.ORIGIN || undefined,
        rpID: env.ORIGIN ? new URL(env.ORIGIN).hostname : undefined,
        rpName: 'Vibekit',
      }),
      twoFactor({
        issuer: 'Vibekit',
        totpOptions: {
          digits: 6,
          period: 30,
        },
        trustDeviceMaxAge: 30 * 24 * 60 * 60,
      }),
      sveltekitCookies(getRequestEvent), // Make sure this is the last plugin in the array
    ],
  })

/**
 * DO NOT USE!
 *
 * This instance is used by the `better-auth` CLI for schema generation ONLY.
 * To access `auth` at runtime, use `event.locals.auth`.
 */
export const auth = createAuth(null!)
