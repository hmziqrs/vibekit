import type { QueueClient, QueueMessage, QueueOptions } from '$lib/server/services/types'

export function createCloudflareQueue(queueBinding: Queue | undefined): QueueClient {
  return {
    async enqueue(message: QueueMessage, options?: QueueOptions): Promise<void> {
      if (!queueBinding) {
        throw new Error('EMAIL_QUEUE binding not available')
      }
      await queueBinding.send(message, {
        delaySeconds: options?.delaySeconds,
      })
    },

    async enqueueBatch(messages: QueueMessage[], options?: QueueOptions): Promise<void> {
      if (!queueBinding) {
        throw new Error('EMAIL_QUEUE binding not available')
      }
      await queueBinding.sendBatch(
        messages.map((message) => ({
          body: message,
          delaySeconds: options?.delaySeconds,
        }))
      )
    },
  }
}
