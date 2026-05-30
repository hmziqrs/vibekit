import { processQueueMessage } from '$lib/server/queue/processor'
import type { EmailClient } from '$lib/server/services/types'

import type { HonkerDb, HonkerJob } from './queue'

/**
 * Start a background claim loop that processes queue messages via Honker.
 * Returns a stop function for graceful shutdown.
 */
export async function startHonkerWorker(
  honkerDb: HonkerDb,
  deps: { emailClient: EmailClient }
): Promise<() => void> {
  const workerId = `worker-${process.pid}`
  let running = true
  const queue = honkerDb.queue('messages')

  // oxlint-disable-next-line no-unmodified-loop-condition
  const loop = async () => {
    // oxlint-disable-next-line no-unmodified-loop-condition
    while (running) {
      try {
        // oxlint-disable-next-line no-await-in-loop
        for await (const job of queue.claim(workerId) as AsyncIterable<HonkerJob>) {
          if (!running) break
          try {
            await processQueueMessage(job.payload, deps)
            job.ack()
          } catch (error) {
            const msg = error instanceof Error ? error.message : String(error)
            console.error(`[queue-worker] Job ${job.id} failed (attempt ${job.attempts}):`, msg)
            job.retry({ delay_s: 60, error: msg })
          }
        }
      } catch (error) {
        // Claim iterator can throw if the DB connection is interrupted
        console.error('[queue-worker] Claim loop error, restarting in 5s:', error)
        // oxlint-disable-next-line no-await-in-loop
        if (running) await new Promise((r) => setTimeout(r, 5000))
      }
    }
  }

  // Run in background — does not block server startup
  loop().catch((error) => {
    console.error('[queue-worker] Worker loop crashed:', error)
  })

  console.log(`[queue-worker] Started (pid=${process.pid})`)

  // Return stop function for graceful shutdown
  return () => {
    running = false
    console.log('[queue-worker] Shutting down')
  }
}
