import type { QueueClient, QueueMessage, QueueOptions } from '$lib/server/services/types'

/** Minimal interface for the Honker database handle. */
export interface HonkerDb {
  queue(name: string): {
    enqueue(payload: unknown, options?: Record<string, unknown>): Promise<unknown>
    claim(workerId: string): AsyncIterable<HonkerJob>
  }
}

/** Minimal interface for a Honker job. */
export interface HonkerJob {
  id: string | number
  payload: QueueMessage
  attempts: number
  ack(): boolean
  retry(options: { delay_s: number; error?: string }): void
  fail(error: string): void
}

export function createHonkerQueue(honkerDb: HonkerDb | null): QueueClient {
  return {
    async enqueue(message: QueueMessage, options?: QueueOptions): Promise<void> {
      if (!honkerDb) {
        console.warn('[queue] Honker not initialized — message dropped', { type: message.type })
        return
      }
      const enqueueOptions: Record<string, unknown> = {}
      if (options?.delaySeconds) {
        enqueueOptions.runAt = Math.floor(Date.now() / 1000) + options.delaySeconds
      }
      await honkerDb.queue('messages').enqueue(message, enqueueOptions)
    },

    async enqueueBatch(messages: QueueMessage[], options?: QueueOptions): Promise<void> {
      if (!honkerDb) {
        console.warn('[queue] Honker not initialized — batch dropped')
        return
      }
      const queue = honkerDb.queue('messages')
      const enqueueOptions: Record<string, unknown> = {}
      if (options?.delaySeconds) {
        enqueueOptions.runAt = Math.floor(Date.now() / 1000) + options.delaySeconds
      }
      for (const message of messages) {
        // oxlint-disable-next-line no-await-in-loop
        await queue.enqueue(message, enqueueOptions)
      }
    },
  }
}
