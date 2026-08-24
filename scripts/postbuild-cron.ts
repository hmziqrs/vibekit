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

/**
 * Injected at module scope (before `var worker_default = {`) — a function
 * declaration is invalid inside the object literal, and sibling methods
 * can only be reached via `this`, which bundlers may rebind.
 */
const originValidation = `
// Validate ORIGIN to prevent SSRF — enforce http(s) scheme
function getOrigin(env) {
  const raw = env.ORIGIN || 'http://localhost:8787'
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https://') {
      throw new Error('Invalid protocol')
    }
    return url.origin
  } catch {
    console.error('[dispatch] Invalid ORIGIN:', raw, '— falling back to localhost')
    return 'http://localhost:8787'
  }
}

`

const scheduledHandler = `
  // Cron scheduled handler — dispatches to API endpoints with x-cron-secret
  async scheduled(
    event: { cron: string },
    env2: { ORIGIN?: string; CRON_SECRET?: string },
    ctx: { waitUntil(promise: Promise<unknown>): void }
  ) {
    const origin = getOrigin(env2)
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
  async queue(
    batch: {
      messages: Array<{
        id: string
        body: unknown
        ack(): void
        retry(options?: { delaySeconds?: number }): void
      }>
    },
    env2: { ORIGIN?: string; CRON_SECRET?: string },
    _ctx: unknown
  ) {
    const origin = getOrigin(env2)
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

/**
 * Splices a method into the `worker_default` object after the method whose
 * closing brace sits at `end`. Adds the separating comma and swallows a
 * comma that may already follow the insertion point — the generated file
 * can carry a trailing comma after the last method, and keeping both
 * would produce invalid `},,` syntax.
 */
function insertMethodAfter(content: string, end: number, handler: string): string {
  const rest = content.slice(end + 1).replace(/^(\s*),/, '$1')
  return `${content.slice(0, end + 1)},${handler}${rest}`
}

/**
 * Finds the closing brace of a method body by matching indentation level.
 *
 * The SvelteKit adapter generates `worker_default = { ... }` where each
 * method's `async` keyword and its closing `}` sit at the same column.
 * We find that column from the marker, then scan forward for the first `}`
 * that appears at exactly that column — no fragile brace counting needed.
 */
function findClosingBrace(content: string, marker: string): number {
  const markerIdx = content.indexOf(marker)
  if (markerIdx === -1) return -1

  // Measure the indentation of the marker line (leading spaces/tabs)
  const lineStart = content.lastIndexOf('\n', markerIdx - 1) + 1
  const indent = content.slice(lineStart, markerIdx).replace(/\S.*/, '').length

  // The opening `{` of the method body is at the end of the marker line
  const openBrace = content.indexOf('{', markerIdx)
  if (openBrace === -1) return -1

  // Scan lines forward from the opening brace. For each line, check if
  // The first non-whitespace character is `}` at the same column as the
  // Method's `async` keyword.
  for (let pos = openBrace + 1; pos < content.length;) {
    const eol = content.indexOf('\n', pos)
    if (eol === -1) break
    const nextLineStart = eol + 1
    const nextEol = content.indexOf('\n', nextLineStart)
    const lineEnd = nextEol === -1 ? content.length : nextEol
    const line = content.slice(nextLineStart, lineEnd)

    // Find first non-whitespace character on this line
    const firstCharIdx = line.search(/\S/)
    if (firstCharIdx === indent && line[firstCharIdx] === '}') {
      return nextLineStart + firstCharIdx
    }

    pos = nextLineStart
  }

  return -1
}

let content: string
try {
  content = readFileSync(workerPath, 'utf8')
} catch {
  console.error('worker.ts not found — run `bun run build` first')
  process.exit(1)
}

// ── Suppress type diagnostics ─────────────────────────────────────────────
// Worker.ts is adapter-generated + vendored JS; its imports (.svelte-kit
// Build artifacts) don't exist outside a build, which svelte-check flags.
// Runtime typing is covered by `wrangler types` (worker-configuration.d.ts).

if (!content.includes('// @ts-nocheck')) {
  content = `// @ts-nocheck — generated worker; imports resolve at build time, not in svelte-check\n${content}`
}

// ── Inject getOrigin helper ──────────────────────────────────────────────

if (!content.includes('function getOrigin(')) {
  // Module scope: insert before the worker_default object declaration
  const objectMarker = 'var worker_default = {'
  const objectIdx = content.indexOf(objectMarker)
  if (objectIdx !== -1) {
    content = `${content.slice(0, objectIdx)}${originValidation}${content.slice(objectIdx)}`
    console.log('Injected getOrigin helper into worker.ts')
  }
}

// ── Inject scheduled handler ──────────────────────────────────────────

if (!content.includes('async scheduled(')) {
  const marker = 'async fetch(req, env2, ctx) {'
  const fetchEnd = findClosingBrace(content, marker)

  if (fetchEnd === -1) {
    console.error('Could not find end of fetch handler — aborting')
    process.exit(1)
  }

  content = insertMethodAfter(content, fetchEnd, scheduledHandler)
  console.log('Injected scheduled handler into worker.ts')
} else {
  console.log('worker.ts already has a scheduled handler — skipping injection')
}

// ── Inject queue handler ──────────────────────────────────────────────

if (!content.includes('async queue(')) {
  // Find the end of the scheduled method to insert after it
  // (signature may span multiple lines — findClosingBrace locates the
  // Opening brace itself, so only the `async scheduled(` prefix matters)
  const scheduledMarker = 'async scheduled('
  const schedEnd = findClosingBrace(content, scheduledMarker)

  if (schedEnd === -1) {
    console.error('Could not find end of scheduled handler — aborting')
    process.exit(1)
  }

  content = insertMethodAfter(content, schedEnd, queueHandler)
  console.log('Injected queue handler into worker.ts')
} else {
  console.log('worker.ts already has a queue handler — skipping injection')
}

writeFileSync(workerPath, content, 'utf8')
