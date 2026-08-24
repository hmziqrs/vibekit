import { relations, sql } from 'drizzle-orm'
import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const user = sqliteTable('user', {
  banExpiresAt: integer('ban_expires_at', { mode: 'timestamp_ms' }),
  banReason: text('ban_reason'),
  bio: text('bio'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .notNull(),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
  displayName: text('display_name'),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).default(false).notNull(),
  id: text('id').primaryKey(),
  image: text('image'),
  lastLoginAt: integer('last_login_at', { mode: 'timestamp_ms' }),
  name: text('name').notNull(),
  onboardingCompleted: integer('onboarding_completed', { mode: 'boolean' }),
  onboardingStep: integer('onboarding_step'),
  // Public author-page handle (/blog/author/[slug]); declared in authConfig
  // user.additionalFields so it survives `bun run auth:schema` regen
  profileSlug: text('profile_slug').unique(),
  role: text({ enum: ['user', 'admin'] }).default('user'),
  status: text({ enum: ['active', 'suspended', 'deactivated'] }).default('active'),
  // Terms columns added by migration 0042 — CLI regen drops these; keep in sync
  termsAcceptedAt: integer('terms_accepted_at', { mode: 'timestamp_ms' }),
  termsAcceptedVersion: text('terms_accepted_version').default('1'),
  timezone: text('timezone'),
  twoFactorEnabled: integer('two_factor_enabled', { mode: 'boolean' }).default(false),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
    .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
})

export const session = sqliteTable(
  'session',
  {
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    id: text('id').primaryKey(),
    ipAddress: text('ip_address'),
    token: text('token').notNull().unique(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_userId_idx').on(table.userId)]
)

export const account = sqliteTable(
  'account',
  {
    accessToken: text('access_token'),
    accessTokenExpiresAt: integer('access_token_expires_at', {
      mode: 'timestamp_ms',
    }),
    accountId: text('account_id').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    id: text('id').primaryKey(),
    idToken: text('id_token'),
    password: text('password'),
    providerId: text('provider_id').notNull(),
    refreshToken: text('refresh_token'),
    refreshTokenExpiresAt: integer('refresh_token_expires_at', {
      mode: 'timestamp_ms',
    }),
    scope: text('scope'),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('account_userId_idx').on(table.userId)]
)

export const verification = sqliteTable(
  'verification',
  {
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    value: text('value').notNull(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)]
)

export const passkey = sqliteTable(
  'passkey',
  {
    aaguid: text('aaguid'),
    backedUp: integer('backed_up', { mode: 'boolean' }).notNull(),
    counter: integer('counter').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }),
    credentialID: text('credential_id').notNull(),
    deviceType: text('device_type').notNull(),
    id: text('id').primaryKey(),
    name: text('name'),
    publicKey: text('public_key').notNull(),
    transports: text('transports'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [
    index('passkey_userId_idx').on(table.userId),
    index('passkey_credentialID_idx').on(table.credentialID),
    // Unique per @better-auth/passkey docs — CLI regen drops these; keep in sync
    uniqueIndex('passkey_credentialID_unique_idx').on(table.credentialID),
  ]
)

export const twoFactor = sqliteTable(
  'two_factor',
  {
    backupCodes: text('backup_codes').notNull(),
    failedVerificationCount: integer('failed_verification_count').default(0),
    id: text('id').primaryKey(),
    lockedUntil: integer('locked_until', { mode: 'timestamp_ms' }),
    secret: text('secret').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    verified: integer('verified', { mode: 'boolean' }).default(true),
  },
  (table) => [
    index('twoFactor_secret_idx').on(table.secret),
    index('twoFactor_userId_idx').on(table.userId),
    // One 2FA secret per user — CLI regen drops this; keep in sync
    uniqueIndex('twoFactor_userId_unique_idx').on(table.userId),
  ]
)

export const rateLimit = sqliteTable('rate_limit', {
  count: integer('count').notNull(),
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  lastRequest: integer('last_request').notNull(),
})

export const userRelations = relations(user, ({ many }) => ({
  accounts: many(account),
  passkeys: many(passkey),
  sessions: many(session),
  twoFactors: many(twoFactor),
}))

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}))

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}))

export const passkeyRelations = relations(passkey, ({ one }) => ({
  user: one(user, {
    fields: [passkey.userId],
    references: [user.id],
  }),
}))

export const twoFactorRelations = relations(twoFactor, ({ one }) => ({
  user: one(user, {
    fields: [twoFactor.userId],
    references: [user.id],
  }),
}))
