import type { Db, Transaction } from "#lib/server/db/client.server.ts";
import { job } from "#lib/server/db/tables/jobs.ts";
import { uuid } from "#lib/server/uuid.ts";
import { and, asc, eq, gte, inArray, lt, lte, or, sql } from "drizzle-orm";

type Milliseconds = number;

export const LEASE_MS: Milliseconds = 60_000;
const BACKOFF_BASE_MS: Milliseconds = 60_000;
const BACKOFF_MAX_MS: Milliseconds = 3_600_000;
const JITTER_MS: Milliseconds = 1000;

export interface JobInput {
  name: string;
  payload: Record<string, unknown>;
  runAt?: Date | undefined;
  dedupeKey?: string | undefined;
  maxAttempts?: number | undefined;
}

export interface Lease {
  id: string;
  fence: number;
}

export type Job = typeof job.$inferSelect;

export class PermanentJobError extends Error {
  readonly responseCode: number | undefined;

  constructor(responseCode?: number) {
    super("The job cannot succeed");
    this.name = "PermanentJobError";
    this.responseCode = responseCode;
  }
}

const listeners = new Set<() => void>();

export function onEnqueue(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function enqueue(db: Db | Transaction, input: JobInput): string | null {
  const row = db
    .insert(job)
    .values({
      id: uuid(),
      name: input.name,
      payload: input.payload,
      ...(input.runAt ? { runAt: input.runAt } : {}),
      ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
      ...(input.maxAttempts ? { maxAttempts: input.maxAttempts } : {}),
    })
    .onConflictDoNothing()
    .returning({ id: job.id })
    .get();
  if (!row) return null;
  for (const listener of listeners) setTimeout(listener, 0);
  return row.id;
}

export function claim(db: Db, input: { names: string[]; owner: string; now?: Date; leaseMs?: Milliseconds }) {
  const now = input.now ?? new Date();
  const expired = and(eq(job.status, "leased"), lt(job.leaseUntil, now));
  db.update(job)
    .set({ status: "dead", leaseOwner: null, leaseUntil: null, lastError: "LeaseExpired" })
    .where(and(inArray(job.name, input.names), expired, gte(job.attempts, job.maxAttempts)))
    .run();
  const next = db
    .select({ id: job.id })
    .from(job)
    .where(and(inArray(job.name, input.names), or(and(eq(job.status, "queued"), lte(job.runAt, now)), expired)))
    .orderBy(asc(job.runAt), asc(job.id))
    .limit(1);
  return db
    .update(job)
    .set({
      status: "leased",
      attempts: sql`${job.attempts} + 1`,
      fence: sql`${job.fence} + 1`,
      leaseOwner: input.owner,
      leaseUntil: new Date(now.getTime() + (input.leaseMs ?? LEASE_MS)),
    })
    .where(inArray(job.id, next))
    .returning()
    .get();
}

function held(lease: Lease) {
  return and(eq(job.id, lease.id), eq(job.fence, lease.fence), eq(job.status, "leased"));
}

type JobUpdate = Partial<Record<keyof Job, unknown>>;

function update(db: Db, lease: Lease, values: JobUpdate): boolean {
  const rows = db
    .update(job)
    .set(values as Partial<Job>)
    .where(held(lease))
    .returning({ id: job.id })
    .all();
  return rows.length > 0;
}

export function renew(db: Db, lease: Lease, now = new Date(), leaseMs = LEASE_MS): boolean {
  return update(db, lease, { leaseUntil: new Date(now.getTime() + leaseMs) });
}

export function complete(db: Db, lease: Lease): boolean {
  return update(db, lease, { status: "done", leaseOwner: null, leaseUntil: null, lastError: null });
}

export function release(db: Db, lease: Lease): boolean {
  return update(db, lease, {
    status: "queued",
    attempts: sql`${job.attempts} - 1`,
    leaseOwner: null,
    leaseUntil: null,
  });
}

export function backoffMs(attempts: number): Milliseconds {
  return Math.min(BACKOFF_BASE_MS * 2 ** (attempts - 1), BACKOFF_MAX_MS);
}

export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return "UnknownError";
  const code = (error as { responseCode?: unknown }).responseCode;
  return typeof code === "number" ? `${error.name} ${code}` : error.name;
}

export function fail(db: Db, lease: Lease, error: unknown, now = new Date()): "dead" | "retry" | "stale" {
  const row = db.select().from(job).where(held(lease)).get();
  if (!row) return "stale";
  const dead = error instanceof PermanentJobError || row.attempts >= row.maxAttempts;
  const delay = backoffMs(row.attempts) + Math.floor(Math.random() * JITTER_MS);
  const updated = update(db, lease, {
    status: dead ? "dead" : "queued",
    runAt: dead ? row.runAt : new Date(now.getTime() + delay),
    leaseOwner: null,
    leaseUntil: null,
    lastError: describeError(error),
  });
  if (!updated) return "stale";
  return dead ? "dead" : "retry";
}
