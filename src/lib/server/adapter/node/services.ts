import 'dotenv/config'
import { setEmailService } from '$lib/server/auth'
import { createEmailService } from '$lib/server/email'
import type { AppServices } from '$lib/server/services/types'

import { createNodeCache } from './cache'
import { createNodeDb } from './db'
import { createNodeEmail } from './email-rest'
import { readNodeEnv } from './env'
import type { HonkerDb } from './queue'
import { createHonkerQueue } from './queue'
import { createNodeStorage } from './storage-filesystem'
import { createS3Storage } from './storage-s3'

/** Module-level singleton: ensures the worker and signal handlers are registered only once. */
let _services: AppServices | undefined
let _initialized = false

export async function createNodeServices(): Promise<AppServices> {
  if (_services) return _services

  const storage = process.env.S3_ENDPOINT ? createS3Storage() : createNodeStorage()
  const emailClient = createNodeEmail()
  const db = await createNodeDb()

  // Initialize Honker queue (graceful no-op if not installed)
  const honkerDb = await initHonkerQueue()
  const queueClient = createHonkerQueue(honkerDb)

  // Start background queue worker once — guards against repeated calls during HMR
  if (honkerDb && !_initialized) {
    _initialized = true
    const { startHonkerWorker } = await import('./queue-worker')
    const stopWorker = await startHonkerWorker(honkerDb, { emailClient })
    const stop = () => stopWorker()
    process.on('SIGTERM', stop)
    process.on('SIGINT', stop)
  }

  const emailService = createEmailService(emailClient, queueClient, db)
  setEmailService(emailService)

  _services = {
    cache: createNodeCache(),
    db,
    email: emailClient,
    env: readNodeEnv(),
    queue: queueClient,
    storage,
  }

  return _services
}

async function initHonkerQueue(): Promise<HonkerDb | null> {
  const isBun = 'Bun' in globalThis
  const packageName = isBun ? '@russellthehippo/honker-bun' : '@russellthehippo/honker-node'

  try {
    const mod = await import(packageName)
    const dbPath = process.env.DATABASE_PATH ?? 'data/vibekit.db'
    console.log(`[queue] Initialized Honker (${packageName}) on ${dbPath}`)
    return mod.open(dbPath) as HonkerDb
  } catch {
    console.warn(`[queue] ${packageName} not available — queue disabled`)
    return null
  }
}
