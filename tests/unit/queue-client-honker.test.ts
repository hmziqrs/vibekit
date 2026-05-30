import { createHonkerQueue } from '$lib/server/adapter/node/queue'
import type { QueueMessage } from '$lib/server/services/types'
import { describe, expect, it, vi } from 'vitest'

describe('createHonkerQueue', () => {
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
    const client = createHonkerQueue(null)
    expect(typeof client.enqueue).toBe('function')
    expect(typeof client.enqueueBatch).toBe('function')
  })

  it('enqueue does not throw when honkerDb is null', async () => {
    const client = createHonkerQueue(null)
    await expect(client.enqueue(testMessage)).resolves.toBeUndefined()
  })

  it('enqueueBatch does not throw when honkerDb is null', async () => {
    const client = createHonkerQueue(null)
    await expect(client.enqueueBatch([testMessage])).resolves.toBeUndefined()
  })

  it('enqueue calls honkerDb.queue().enqueue() with message', async () => {
    const mockEnqueue = vi.fn().mockResolvedValue(undefined)
    const mockHonkerDb = {
      queue: vi.fn().mockReturnValue({ enqueue: mockEnqueue }),
    }

    const client = createHonkerQueue(mockHonkerDb as never)
    await client.enqueue(testMessage)

    expect(mockHonkerDb.queue).toHaveBeenCalledWith('messages')
    expect(mockEnqueue).toHaveBeenCalledTimes(1)
    expect(mockEnqueue).toHaveBeenCalledWith(testMessage, {})
  })

  it('enqueue passes runAt option when delaySeconds is set', async () => {
    const mockEnqueue = vi.fn().mockResolvedValue(undefined)
    const mockHonkerDb = {
      queue: vi.fn().mockReturnValue({ enqueue: mockEnqueue }),
    }

    const client = createHonkerQueue(mockHonkerDb as never)
    await client.enqueue(testMessage, { delaySeconds: 120 })

    const options = mockEnqueue.mock.calls[0][1] as Record<string, unknown>
    expect(options.runAt).toBeTypeOf('number')
  })

  it('enqueueBatch sends each message via honker', async () => {
    const mockEnqueue = vi.fn().mockResolvedValue(undefined)
    const mockHonkerDb = {
      queue: vi.fn().mockReturnValue({ enqueue: mockEnqueue }),
    }

    const client = createHonkerQueue(mockHonkerDb as never)
    const messages = [testMessage, testMessage]
    await client.enqueueBatch(messages)

    expect(mockEnqueue).toHaveBeenCalledTimes(2)
  })

  it('enqueue propagates errors from honkerDb.queue().enqueue()', async () => {
    const mockEnqueue = vi.fn().mockRejectedValue(new Error('DB write failed'))
    const mockHonkerDb = {
      queue: vi.fn().mockReturnValue({ enqueue: mockEnqueue }),
    }

    const client = createHonkerQueue(mockHonkerDb as never)
    await expect(client.enqueue(testMessage)).rejects.toThrow('DB write failed')
  })

  it('enqueueBatch passes runAt option when delaySeconds is set', async () => {
    const mockEnqueue = vi.fn().mockResolvedValue(undefined)
    const mockHonkerDb = {
      queue: vi.fn().mockReturnValue({ enqueue: mockEnqueue }),
    }

    const client = createHonkerQueue(mockHonkerDb as never)
    const messages = [testMessage, testMessage]
    await client.enqueueBatch(messages, { delaySeconds: 120 })

    expect(mockEnqueue).toHaveBeenCalledTimes(2)
    for (const call of mockEnqueue.mock.calls) {
      const options = call[1] as Record<string, unknown>
      expect(options.runAt).toBeTypeOf('number')
    }
  })

  it('enqueueBatch handles empty array without calling enqueue', async () => {
    const mockEnqueue = vi.fn().mockResolvedValue(undefined)
    const mockHonkerDb = {
      queue: vi.fn().mockReturnValue({ enqueue: mockEnqueue }),
    }

    const client = createHonkerQueue(mockHonkerDb as never)
    await client.enqueueBatch([])

    expect(mockEnqueue).not.toHaveBeenCalled()
  })

  it('enqueueBatch propagates errors from honkerDb.queue().enqueue()', async () => {
    const mockEnqueue = vi.fn().mockRejectedValue(new Error('DB write failed'))
    const mockHonkerDb = {
      queue: vi.fn().mockReturnValue({ enqueue: mockEnqueue }),
    }

    const client = createHonkerQueue(mockHonkerDb as never)
    await expect(client.enqueueBatch([testMessage])).rejects.toThrow('DB write failed')
  })
})
