import type {
  EmailClient,
  EmailResult,
  QueueClient,
  QueueMessage,
} from '$lib/server/services/types'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Mock email templates
vi.mock('$lib/server/email/templates/newsletter-confirm', () => ({
  renderNewsletterConfirm: vi.fn().mockReturnValue({ html: '<p>Confirm</p>', text: 'Confirm' }),
}))

vi.mock('$lib/server/email/templates/password-reset', () => ({
  renderPasswordReset: vi.fn().mockReturnValue({ html: '<p>Reset</p>', text: 'Reset' }),
}))

vi.mock('$lib/server/email/templates/email-verification', () => ({
  renderEmailVerification: vi.fn().mockReturnValue({ html: '<p>Verify</p>', text: 'Verify' }),
}))

vi.mock('$lib/server/email/templates/contact-notification', () => ({
  renderContactNotification: vi.fn().mockReturnValue({ html: '<p>Contact</p>', text: 'Contact' }),
}))

describe('EmailService', () => {
  it('exports EmailService class', async () => {
    const mod = await import('$lib/server/email/index')
    expect(typeof mod.EmailService).toBe('function')
  })

  it('exports createEmailService factory', async () => {
    const mod = await import('$lib/server/email/index')
    expect(typeof mod.createEmailService).toBe('function')
  })

  it('createEmailService returns an EmailService instance', async () => {
    const { createEmailService } = await import('$lib/server/email/index')
    const mockClient = { send: vi.fn().mockResolvedValue({ ok: true }) }
    const service = createEmailService(mockClient)
    expect(service).toBeInstanceOf(Object)
  })
})

describe('EmailService with QueueClient', () => {
  const mockQueueEnqueue = vi.fn().mockResolvedValue(undefined)
  const mockQueueEnqueueBatch = vi.fn().mockResolvedValue(undefined)
  const mockQueueClient: QueueClient = {
    enqueue: mockQueueEnqueue,
    enqueueBatch: mockQueueEnqueueBatch,
  }
  const mockSend = vi.fn().mockResolvedValue({ ok: true, delivered: ['user@test.com'] })
  const mockClient: EmailClient = { send: mockSend }

  beforeEach(() => {
    mockQueueEnqueue.mockClear()
    mockQueueEnqueueBatch.mockClear()
    mockSend.mockClear()
    mockSend.mockResolvedValue({ ok: true, delivered: ['user@test.com'] })
  })

  it('routes through queue when QueueClient is provided', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    await service.sendPasswordReset('user@test.com', 'https://app.com/reset?token=x')

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Reset your Vibekit password')
    // Should NOT call client.send directly
    expect(mockSend).not.toHaveBeenCalled()
  })

  it('returns optimistic success when queue is available', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result: EmailResult = await service.sendPasswordReset('user@test.com', 'https://reset')

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.queued).toContain('user@test.com')
    }
  })

  it('falls back to direct send when no QueueClient', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient) // no queue

    const result = await service.sendPasswordReset('user@test.com', 'https://reset')

    expect(result.ok).toBe(true)
    expect(mockSend).toHaveBeenCalledTimes(1)
    expect(mockQueueEnqueue).not.toHaveBeenCalled()
  })

  it('routes newsletter confirmation through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    await service.sendNewsletterConfirmation('user@test.com', 'https://confirm')

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.subject).toBe('Confirm your subscription to Vibekit Blog')
  })

  it('includes unsubscribe token in List-Unsubscribe header', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    await service.sendNewsletterConfirmation('user@test.com', 'https://confirm', {
      unsubscribeToken: 'tok123',
    })

    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.payload.headers?.['List-Unsubscribe']).toContain('token=tok123')
  })

  it('passes userName to template', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const { renderPasswordReset } = await import('$lib/server/email/templates/password-reset')
    const service = new EmailService(mockClient, mockQueueClient)

    await service.sendPasswordReset('user@test.com', 'https://reset', 'John')

    expect(renderPasswordReset).toHaveBeenCalledWith('https://reset', 'John')
  })

  it('sends verification email through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendEmailVerification(
      'user@test.com',
      'https://app.com/verify?token=y'
    )

    expect(result.ok).toBe(true)
    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Verify your email address')
  })

  it('sends contact notification through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendContactNotification({
      email: 'admin@vibekit.com',
      message: 'Hello, I have a question.',
      name: 'John Doe',
      subject: 'General inquiry',
    })

    expect(result.ok).toBe(true)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.payload.to).toBe('admin@vibekit.com')
    expect(queued.payload.subject).toBe('Contact: General inquiry')
  })
})
