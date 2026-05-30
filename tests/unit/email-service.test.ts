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

vi.mock('$lib/server/email/templates/welcome', () => ({
  renderWelcome: vi.fn().mockReturnValue({ html: '<p>Welcome</p>', text: 'Welcome' }),
}))

vi.mock('$lib/server/email/templates/billing', () => ({
  renderPaymentFailed: vi.fn().mockReturnValue({ html: '<p>Failed</p>', text: 'Failed' }),
  renderPaymentSucceeded: vi.fn().mockReturnValue({ html: '<p>Succeeded</p>', text: 'Succeeded' }),
  renderSubscriptionCanceled: vi
    .fn()
    .mockReturnValue({ html: '<p>Canceled</p>', text: 'Canceled' }),
  renderTrialEndingSoon: vi.fn().mockReturnValue({ html: '<p>Trial</p>', text: 'Trial' }),
  renderPlanChanged: vi.fn().mockReturnValue({ html: '<p>Changed</p>', text: 'Changed' }),
}))

vi.mock('$lib/server/email/templates/security-alert', () => ({
  renderSecurityAlert: vi.fn().mockReturnValue({ html: '<p>Alert</p>', text: 'Alert' }),
}))

vi.mock('$lib/server/email/templates/account-suspended', () => ({
  renderAccountSuspended: vi.fn().mockReturnValue({ html: '<p>Suspended</p>', text: 'Suspended' }),
}))

vi.mock('$lib/server/email/templates/team-invite', () => ({
  renderTeamInvite: vi.fn().mockReturnValue({ html: '<p>Invite</p>', text: 'Invite' }),
}))

vi.mock('$lib/server/email/templates/account-deleted', () => ({
  renderAccountDeleted: vi.fn().mockReturnValue({ html: '<p>Deleted</p>', text: 'Deleted' }),
}))

vi.mock('$lib/server/email/templates/comment-notification', () => ({
  renderCommentNotification: vi.fn().mockReturnValue({ html: '<p>Comment</p>', text: 'Comment' }),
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
      expect(result.delivered).toEqual([])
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

  // --- Queue-routing tests for previously uncovered methods ---

  it('routes sendWelcome through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendWelcome('user@test.com', 'Alice')

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Welcome to Vibekit!')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendPaymentFailed through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendPaymentFailed('user@test.com', {
      planName: 'Pro',
      userName: 'Alice',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Payment failed — action required')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendPaymentSucceeded through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendPaymentSucceeded('user@test.com', {
      amount: '$9.99',
      periodEnd: '2025-07-01',
      planName: 'Pro',
      userName: 'Alice',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Payment receipt — $9.99')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendSubscriptionCanceled through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendSubscriptionCanceled('user@test.com', {
      endDate: '2025-07-01',
      planName: 'Pro',
      userName: 'Alice',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Subscription canceled')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendTrialEndingSoon through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendTrialEndingSoon('user@test.com', {
      planName: 'Pro',
      trialEndDate: '2025-06-15',
      userName: 'Alice',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Your Pro trial ends soon')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendPlanChanged through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendPlanChanged('user@test.com', {
      effectiveDate: '2025-06-01',
      newPlanName: 'Pro',
      oldPlanName: 'Free',
      userName: 'Alice',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Subscription updated — Pro')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendSecurityAlert through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendSecurityAlert('user@test.com', {
      eventTime: '2025-06-01T12:00:00Z',
      eventType: 'new_device',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Security alert: new device')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendAccountSuspended through queue (no expiry)', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendAccountSuspended('user@test.com', {
      reason: 'Terms violation',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Your account has been suspended')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendAccountSuspended through queue (with expiry)', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendAccountSuspended('user@test.com', {
      expiresAt: '2025-07-01',
      reason: 'Terms violation',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.subject).toBe('Your account has been temporarily suspended')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendTeamInvite through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendTeamInvite('user@test.com', {
      expiresAt: '2025-07-01',
      inviteUrl: 'https://app.com/invite/abc',
      inviterName: 'Bob',
      organizationName: 'Acme Inc',
      role: 'member',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Bob invited you to join Acme Inc')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendAccountDeleted through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendAccountDeleted('user@test.com', {
      reactivationUrl: 'https://app.com/reactivate?token=x',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('Your account has been deleted')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })

  it('routes sendCommentNotification through queue', async () => {
    const { EmailService } = await import('$lib/server/email/index')
    const service = new EmailService(mockClient, mockQueueClient)

    const result = await service.sendCommentNotification('user@test.com', {
      commentAuthorName: 'Bob',
      commentExcerpt: 'Great post!',
      postTitle: 'Hello World',
      postUrl: 'https://vibekit.com/blog/hello-world',
    })

    expect(mockQueueEnqueue).toHaveBeenCalledTimes(1)
    const queued = mockQueueEnqueue.mock.calls[0][0] as QueueMessage
    expect(queued.type).toBe('send_email')
    expect(queued.payload.to).toBe('user@test.com')
    expect(queued.payload.subject).toBe('New comment on "Hello World"')
    expect(mockSend).not.toHaveBeenCalled()
    expect(result.ok).toBe(true)
  })
})
