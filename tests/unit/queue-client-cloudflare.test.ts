import { createCloudflareQueue } from '$lib/server/adapter/cloudflare/queue'
import type { QueueMessage } from '$lib/server/services/types'
import { describe, expect, it, vi } from 'vitest'

function createMockQueue(send?: (body: unknown, options?: unknown) => Promise<unknown>) {
  return {
    send: send ?? vi.fn().mockResolvedValue(undefined),
    sendBatch: vi.fn().mockResolvedValue(undefined),
    metrics: {} as never,
  } as unknown as Queue
}

describe('createCloudflareQueue', () => {
  const testMessage: QueueMessage = {
    payload: {
      from: 'noreply@vibekit.com',
      html: '<p>Test</p>',
      subject: 'Test',
      text: 'Test',
      to: 'user@test.com',
    },
    type: 'send_email',
  }

  it('returns a QueueClient with enqueue and enqueueBatch methods', () => {
    const client = createCloudflareQueue(undefined)
    expect(typeof client.enqueue).toBe('function')
    expect(typeof client.enqueueBatch).toBe('function')
  })

  it('enqueue throws when binding is undefined', async () => {
    const client = createCloudflareQueue(undefined)
    await expect(client.enqueue(testMessage)).rejects.toThrow('EMAIL_QUEUE binding not available')
  })

  it('enqueueBatch throws when binding is undefined', async () => {
    const client = createCloudflareQueue(undefined)
    await expect(client.enqueueBatch([testMessage])).rejects.toThrow(
      'EMAIL_QUEUE binding not available'
    )
  })

  it('enqueue calls binding.send with message', async () => {
    const mockSend = vi.fn().mockResolvedValue(undefined)
    const client = createCloudflareQueue(createMockQueue(mockSend))

    await client.enqueue(testMessage)

    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockSend).toHaveBeenCalledWith(testMessage, { delaySeconds: undefined })
  })

  it('enqueue passes delaySeconds option', async () => {
    const mockSend = vi.fn().mockResolvedValue(undefined)
    const client = createCloudflareQueue(createMockQueue(mockSend))

    await client.enqueue(testMessage, { delaySeconds: 60 })

    expect(mockSend).toHaveBeenCalledWith(testMessage, { delaySeconds: 60 })
  })

  it('enqueueBatch calls binding.sendBatch with shaped messages', async () => {
    const mockSendBatch = vi.fn().mockResolvedValue(undefined)
    const mockQueue = {
      send: vi.fn().mockResolvedValue(undefined),
      sendBatch: mockSendBatch,
      metrics: {} as never,
    } as unknown as Queue
    const client = createCloudflareQueue(mockQueue)

    const messages = [testMessage, testMessage, testMessage]
    await client.enqueueBatch(messages)

    expect(mockSendBatch).toHaveBeenCalledTimes(1)
    expect(mockSendBatch).toHaveBeenCalledWith(
      messages.map((message) => ({ body: message, delaySeconds: undefined }))
    )
  })

  it('enqueueBatch passes delaySeconds option', async () => {
    const mockSendBatch = vi.fn().mockResolvedValue(undefined)
    const mockQueue = {
      send: vi.fn().mockResolvedValue(undefined),
      sendBatch: mockSendBatch,
      metrics: {} as never,
    } as unknown as Queue
    const client = createCloudflareQueue(mockQueue)

    await client.enqueueBatch([testMessage], { delaySeconds: 30 })

    expect(mockSendBatch).toHaveBeenCalledWith([{ body: testMessage, delaySeconds: 30 }])
  })

  it('enqueue propagates binding.send() errors', async () => {
    const error = new Error('queue service unavailable')
    const mockSend = vi.fn().mockRejectedValue(error)
    const client = createCloudflareQueue(createMockQueue(mockSend))

    await expect(client.enqueue(testMessage)).rejects.toThrow('queue service unavailable')
  })

  it('enqueueBatch handles empty array', async () => {
    const mockSendBatch = vi.fn().mockResolvedValue(undefined)
    const mockQueue = {
      send: vi.fn().mockResolvedValue(undefined),
      sendBatch: mockSendBatch,
      metrics: {} as never,
    } as unknown as Queue
    const client = createCloudflareQueue(mockQueue)

    await client.enqueueBatch([])

    expect(mockSendBatch).toHaveBeenCalledTimes(1)
    expect(mockSendBatch).toHaveBeenCalledWith([])
  })

  it('enqueueBatch propagates binding.sendBatch() errors', async () => {
    const error = new Error('batch send failed')
    const mockQueue = {
      send: vi.fn().mockResolvedValue(undefined),
      sendBatch: vi.fn().mockRejectedValue(error),
      metrics: {} as never,
    } as unknown as Queue
    const client = createCloudflareQueue(mockQueue)

    await expect(client.enqueueBatch([testMessage])).rejects.toThrow('batch send failed')
  })
})
