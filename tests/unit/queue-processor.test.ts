import { processQueueMessage, queueMessageSchema } from '$lib/server/queue/processor'
import type { EmailClient, QueueMessage } from '$lib/server/services/types'
import { describe, expect, it, vi } from 'vitest'

describe('processQueueMessage', () => {
  const mockEmailClient: EmailClient = {
    send: vi.fn().mockResolvedValue({ ok: true, delivered: ['user@test.com'] }),
  }

  it('processes send_email message', async () => {
    const message: QueueMessage = {
      payload: {
        from: 'noreply@vibekit.com',
        html: '<p>Hello</p>',
        subject: 'Test',
        text: 'Hello',
        to: 'user@test.com',
      },
      type: 'send_email',
    }

    await processQueueMessage(message, { emailClient: mockEmailClient })

    expect(mockEmailClient.send).toHaveBeenCalledTimes(1)
    expect(mockEmailClient.send).toHaveBeenCalledWith(message.payload)
  })

  it('throws on failed email send', async () => {
    const failClient: EmailClient = {
      send: vi.fn().mockResolvedValue({ ok: false, reason: 'SMTP error' }),
    }

    const message: QueueMessage = {
      payload: {
        from: 'noreply@vibekit.com',
        subject: 'Fail',
        to: 'user@test.com',
      },
      type: 'send_email',
    }

    await expect(processQueueMessage(message, { emailClient: failClient })).rejects.toThrow(
      'Email send failed: SMTP error'
    )
  })

  it('throws on unknown message type', async () => {
    const message = {
      payload: {},
      type: 'unknown_type',
    } as unknown as QueueMessage

    await expect(processQueueMessage(message, { emailClient: mockEmailClient })).rejects.toThrow(
      'Unknown queue message type: unknown_type'
    )
  })

  it('does not throw when send resolves with ok:true but empty delivered array', async () => {
    const emptyDeliveredClient: EmailClient = {
      send: vi.fn().mockResolvedValue({ ok: true, delivered: [] }),
    }

    const message: QueueMessage = {
      payload: {
        from: 'noreply@vibekit.com',
        subject: 'Test',
        to: 'user@test.com',
      },
      type: 'send_email',
    }

    await expect(
      processQueueMessage(message, { emailClient: emptyDeliveredClient })
    ).resolves.toBeUndefined()

    expect(emptyDeliveredClient.send).toHaveBeenCalledTimes(1)
  })

  it('propagates exceptions from emailClient.send()', async () => {
    const throwingClient: EmailClient = {
      send: vi.fn().mockRejectedValue(new Error('Network timeout')),
    }

    const message: QueueMessage = {
      payload: {
        from: 'noreply@vibekit.com',
        subject: 'Test',
        to: 'user@test.com',
      },
      type: 'send_email',
    }

    await expect(processQueueMessage(message, { emailClient: throwingClient })).rejects.toThrow(
      'Network timeout'
    )
  })
})

describe('queueMessageSchema', () => {
  it('validates a well-formed send_email message', () => {
    const result = queueMessageSchema.safeParse({
      payload: {
        from: 'noreply@vibekit.com',
        subject: 'Test',
        to: 'user@test.com',
      },
      type: 'send_email',
    })

    expect(result.success).toBe(true)
  })

  it('validates message with all optional fields', () => {
    const result = queueMessageSchema.safeParse({
      payload: {
        from: 'noreply@vibekit.com',
        headers: { 'X-Custom': 'value' },
        html: '<p>Test</p>',
        replyTo: 'reply@vibekit.com',
        subject: 'Test',
        text: 'Test',
        to: ['user@test.com', 'other@test.com'],
      },
      type: 'send_email',
    })

    expect(result.success).toBe(true)
  })

  it('rejects message with missing required fields', () => {
    const result = queueMessageSchema.safeParse({
      payload: { subject: 'Test' },
      type: 'send_email',
    })

    expect(result.success).toBe(false)
  })

  it('rejects message with unknown type', () => {
    const result = queueMessageSchema.safeParse({
      payload: { from: 'a@b.com', subject: 'Test', to: 'c@d.com' },
      type: 'process_payment',
    })

    expect(result.success).toBe(false)
  })

  it('rejects completely malformed input', () => {
    const result = queueMessageSchema.safeParse('not an object')

    expect(result.success).toBe(false)
  })
})
