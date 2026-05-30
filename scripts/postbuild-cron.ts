/**
 * Postbuild script: injects `scheduled` and `queue` handlers into the generated
 * worker.ts so that Cloudflare Workers cron triggers and queue consumers dispatch
 * to our Hono API endpoints.
 *
 * Usage: bun run postbuild (automatically run after `bun run build`)
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const workerPath = resolve(import.meta.dirname, '..', 'worker.ts')

const scheduledHandler = `
  // Cron scheduled handler — dispatches to API endpoints with x-cron-secret
  async scheduled(event, env2, ctx) {
    const origin = env2.ORIGIN || 'http://localhost:8787'
    const headers = { 'x-cron-secret': env2.CRON_SECRET || '' }

    if (event.cron === '*/5 * * * *') {
      ctx.waitUntil(
        Promise.all([
          fetch(origin + '/api/admin/publish-scheduled', { method: 'POST', headers })
            .then((r) => r.json())
            .then((d) => console.log('[cron:5min] publish:', JSON.stringify(d)))
            .catch((e) => console.error('[cron:5min] publish:', e.message)),
          fetch(origin + '/api/admin/retry-webhooks', { method: 'POST', headers })
            .then((r) => r.json())
            .then((d) => console.log('[cron:5min] webhooks:', JSON.stringify(d)))
            .catch((e) => console.error('[cron:5min] webhooks:', e.message)),
        ])
      )
    }

    if (event.cron === '0 3 * * *') {
      ctx.waitUntil(
        fetch(origin + '/api/admin/cleanup', { method: 'POST', headers })
          .then((r) => r.json())
          .then((d) => console.log('[cron:daily] cleanup:', JSON.stringify(d)))
          .catch((e) => console.error('[cron:daily] cleanup:', e.message))
      )
    }
  },`

const queueHandler = `
  // Queue consumer handler — processes messages from Cloudflare Queues
  // Dispatches to the Hono /api/internal/queue/process endpoint (same pattern as cron)
  async queue(batch, env2, ctx) {
    const origin = env2.ORIGIN || 'http://localhost:8787'
    const headers = {
      'content-type': 'application/json',
      'x-cron-secret': env2.CRON_SECRET || ''
    }

    for (const message of batch.messages) {
      try {
        const res = await fetch(origin + '/api/internal/queue/process', {
          method: 'POST',
          headers,
          body: JSON.stringify(message.body)
        })
        if (res.ok) {
          message.ack()
        } else {
          console.error('[queue] message', message.id, 'failed:', res.status)
          message.retry({ delaySeconds: 60 })
        }
      } catch (e) {
        console.error('[queue] message', message.id, 'error:', e)
        message.retry({ delaySeconds: 60 })
      }
    }
  },`

let content: string
try {
  content = readFileSync(workerPath, 'utf8')
} catch {
  console.error('worker.ts not found — run `bun run build` first')
  process.exit(1)
}

// ── Inject scheduled handler ──────────────────────────────────────────

if (!content.includes('async scheduled(')) {
  const marker = 'async fetch(req, env2, ctx) {'
  const idx = content.indexOf(marker)
  if (idx === -1) {
    console.error('Could not find fetch handler in worker.ts — aborting')
    process.exit(1)
  }

  // Find the end of the fetch method (matching closing brace)
  let braceCount = 0
  let fetchEnd = -1
  let inFetch = false
  for (let i = idx; i < content.length; i++) {
    if (content[i] === '{') {
      braceCount++
      inFetch = true
    } else if (content[i] === '}') {
      braceCount--
      if (inFetch && braceCount === 0) {
        fetchEnd = i
        break
      }
    }
  }

  if (fetchEnd === -1) {
    console.error('Could not find end of fetch handler — aborting')
    process.exit(1)
  }

  content = `${content.slice(0, fetchEnd + 1)},${scheduledHandler}${content.slice(fetchEnd + 1)}`
  console.log('Injected scheduled handler into worker.ts')
} else {
  console.log('worker.ts already has a scheduled handler — skipping injection')
}

// ── Inject queue handler ──────────────────────────────────────────────

if (!content.includes('async queue(')) {
  // Find the end of the scheduled method to insert after it
  const scheduledMarker = 'async scheduled(event, env2, ctx) {'
  const schedIdx = content.indexOf(scheduledMarker)
  if (schedIdx === -1) {
    console.error('Could not find scheduled handler — cannot inject queue handler')
    process.exit(1)
  }

  // Find the end of the scheduled method (matching closing brace)
  let braceCount = 0
  let schedEnd = -1
  let inMethod = false
  for (let i = schedIdx; i < content.length; i++) {
    if (content[i] === '{') {
      braceCount++
      inMethod = true
    } else if (content[i] === '}') {
      braceCount--
      if (inMethod && braceCount === 0) {
        schedEnd = i
        break
      }
    }
  }

  if (schedEnd === -1) {
    console.error('Could not find end of scheduled handler — aborting')
    process.exit(1)
  }

  content = `${content.slice(0, schedEnd + 1)},${queueHandler}${content.slice(schedEnd + 1)}`
  console.log('Injected queue handler into worker.ts')
} else {
  console.log('worker.ts already has a queue handler — skipping injection')
}

writeFileSync(workerPath, content, 'utf8')
