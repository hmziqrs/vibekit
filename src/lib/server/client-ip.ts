import type { RequestEvent } from '@sveltejs/kit'

/**
 * Resolve the caller's IP for rate limiting / lockout / spam scoring.
 *
 * Never throws: `event.getClientAddress()` can fail in the dev server
 * (IPv6 loopback, proxied/HMR requests) and behind some proxies — a failed
 * lookup must never 500 the request. Order: Cloudflare header, first
 * x-forwarded-for hop, socket address, then 'unknown'.
 */
export function getClientIp(event: RequestEvent): string {
  const cfIp = event.request.headers.get('cf-connecting-ip')
  if (cfIp) return cfIp

  const forwarded = event.request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()

  try {
    return event.getClientAddress() ?? 'unknown'
  } catch {
    return 'unknown'
  }
}
