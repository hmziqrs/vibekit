import type { EmailClient, QueueMessage } from '$lib/server/services/types'
import { z } from 'zod/v4'

/** Runtime validation schema for incoming queue messages. */
export const queueMessageSchema = z.discriminatedUnion('type', [
  z.object({
    payload: z.object({
      from: z.string(),
      headers: z.record(z.string(), z.string()).optional(),
      html: z.string().optional(),
      replyTo: z.string().optional(),
      subject: z.string(),
      text: z.string().optional(),
      to: z.union([z.string(), z.array(z.string())]),
    }),
    type: z.literal('send_email'),
  }),
])

/**
 * Process a single queue message. Called by both the Cloudflare queue consumer
 * (via Hono endpoint) and the Honker background worker.
 */
export async function processQueueMessage(
  message: QueueMessage,
  deps: { emailClient: EmailClient }
): Promise<void> {
  switch (message.type) {
    case 'send_email': {
      const result = await deps.emailClient.send(message.payload)
      if (!result.ok) {
        throw new Error(`Email send failed: ${result.reason}`)
      }
      break
    }
    default: {
      throw new Error(
        `Unknown queue message type: ${(message as QueueMessage & { type: string }).type}`
      )
    }
  }
}
