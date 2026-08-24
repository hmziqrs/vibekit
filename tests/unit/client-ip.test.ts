import { getClientIp } from '$lib/server/client-ip'
import { describe, expect, it } from 'vitest'

function makeEvent(headers: Record<string, string>, clientAddress?: () => string) {
  return {
    getClientAddress: clientAddress ?? (() => '203.0.113.10'),
    request: { headers: new Headers(headers) },
  } as Parameters<typeof getClientIp>[0]
}

describe('getClientIp', () => {
  it('prefers the Cloudflare header when present', () => {
    const event = makeEvent({
      'cf-connecting-ip': '198.51.100.7',
      'x-forwarded-for': '203.0.113.99',
    })
    expect(getClientIp(event)).toBe('198.51.100.7')
  })

  it('uses the first x-forwarded-for hop otherwise', () => {
    const event = makeEvent({ 'x-forwarded-for': '203.0.113.1, 10.0.0.1' })
    expect(getClientIp(event)).toBe('203.0.113.1')
  })

  it('falls back to event.getClientAddress()', () => {
    expect(getClientIp(makeEvent({}))).toBe('203.0.113.10')
  })

  it('never throws when getClientAddress fails (dev IPv6 loopback)', () => {
    const event = makeEvent({}, () => {
      throw new Error('Could not determine clientAddress')
    })
    expect(getClientIp(event)).toBe('unknown')
  })

  it('treats a null socket address as unknown', () => {
    const event = makeEvent({}, () => undefined as unknown as string)
    expect(getClientIp(event)).toBe('unknown')
  })
})
