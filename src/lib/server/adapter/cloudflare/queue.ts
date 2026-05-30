import type { QueueClient, QueueMessage, QueueOptions } from '$lib/server/services/types'

export function createCloudflareQueue(queueBinding: Queue | undefined): QueueClient {
  return {
    async enqueue(message: QueueMessage, options?: QueueOptions): Promise<void> {
      if (!queueBinding) {
        console.warn('[queue] EMAIL_QUEUE binding not available — message dropped')
        return
      }
      await queueBinding.send(message, {
        delaySeconds: options?.delaySeconds,
      })
    },

    async enqueueBatch(messages: QueueMessage[], options?: QueueOptions): Promise<void> {
      if (!queueBinding) {
        console.warn('[queue] EMAIL_QUEUE binding not available — batch dropped')
        return
      }
      await queueBinding.sendBatch(
        messages.map((message) => ({
          body: message,
          delaySeconds: options?.delaySeconds,
        })),
      )
    },
  }
}
