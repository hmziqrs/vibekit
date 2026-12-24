import { transact, type Db } from "#lib/server/db/client.server.ts";
import { schedule } from "#lib/server/db/tables/jobs.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import type { JobHandler, JobModule, Schedule } from "#lib/server/jobs/job-module.ts";
import { createLogger } from "#lib/server/logger.ts";
import { claim, complete, enqueue, fail, onEnqueue, release, renew, type Job } from "#lib/server/queue/queue.server.ts";

const logger = createLogger("worker");

export interface RunnerOptions {
  deps: Deps;
  modules: JobModule[];
  pollMs?: number;
  scheduleMs?: number;
  renewMs?: number;
  shutdownTimeoutMs?: number;
  graceMs?: number;
}

export interface Runner {
  start(): void;
  stop(): Promise<void>;
}

interface Active {
  job: Job;
  controller: AbortController;
  done: Promise<void>;
}

export function tickSchedules(db: Db, schedules: Schedule[], now = Date.now()): void {
  for (const { name, everyMs, offsetMs = 0 } of schedules) {
    const tick = Math.floor((now - offsetMs) / everyMs);
    transact(db, (tx) => {
      const inserted = tx.insert(schedule).values({ name, tick }).onConflictDoNothing().returning().get();
      if (inserted) enqueue(tx, { name, payload: {}, dedupeKey: `${name}:${tick}` });
    });
  }
}

function collectHandlers(modules: JobModule[]): Map<string, JobHandler> {
  const handlers = new Map<string, JobHandler>();
  for (const [name, handler] of modules.flatMap((module) => Object.entries(module.handlers))) {
    if (handlers.has(name)) throw new Error(`Two job handlers are named ${name}`);
    handlers.set(name, handler);
  }
  return handlers;
}

class JobRunner implements Runner {
  private readonly options: RunnerOptions;
  private readonly handlers: Map<string, JobHandler>;
  private readonly schedules: Schedule[];
  private readonly active = new Map<string, Active>();
  private readonly owner = Bun.randomUUIDv7();
  private readonly cleanups: (() => void)[] = [];
  private stopping: Promise<void> | undefined;

  constructor(options: RunnerOptions) {
    this.options = options;
    this.handlers = collectHandlers(options.modules);
    this.schedules = options.modules.flatMap((module) => module.schedules ?? []);
  }

  start(): void {
    const poll = setInterval(() => this.pump(), this.options.pollMs ?? 1000);
    const ticker = setInterval(() => this.tick(), this.options.scheduleMs ?? 60_000);
    this.cleanups.push(
      () => clearInterval(poll),
      () => clearInterval(ticker),
      onEnqueue(() => this.pump()),
    );
    this.tick();
    this.pump();
  }

  stop(): Promise<void> {
    this.stopping ??= this.drain();
    return this.stopping;
  }

  private tick(): void {
    try {
      tickSchedules(this.options.deps.db, this.schedules);
    } catch (error) {
      logger.error("Schedule tick failed", { error });
    }
  }

  private pump(): void {
    if (this.stopping) return;
    try {
      for (const [name, handler] of this.handlers) this.fill(name, handler);
    } catch (error) {
      logger.error("Job claim failed", { error });
    }
  }

  private fill(name: string, handler: JobHandler): void {
    let running = [...this.active.values()].filter((entry) => entry.job.name === name).length;
    for (; running < (handler.concurrency ?? 1); running++) {
      const job = claim(this.options.deps.db, { names: [name], owner: this.owner });
      if (!job) return;
      const controller = new AbortController();
      const entry: Active = { job, controller, done: Promise.resolve() };
      this.active.set(job.id, entry);
      entry.done = this.execute(entry, handler);
    }
  }

  private async execute({ job, controller }: Active, handler: JobHandler): Promise<void> {
    const { db } = this.options.deps;
    const renewal = setInterval(() => {
      if (!renew(db, job)) controller.abort();
    }, this.options.renewMs ?? 20_000);
    try {
      await Promise.resolve();
      await handler.run({ deps: this.options.deps, jobId: job.id, payload: job.payload, signal: controller.signal });
      this.settle(job, () => complete(db, job));
    } catch (error) {
      const interrupted = controller.signal.aborted && this.stopping !== undefined;
      if (!interrupted) logger.warn("Job failed", { jobId: job.id, name: job.name, attempts: job.attempts });
      this.settle(job, () => (interrupted ? release(db, job) : fail(db, job, error)));
    } finally {
      clearInterval(renewal);
    }
  }

  private settle(job: Job, write: () => unknown): void {
    if (!this.active.delete(job.id)) return;
    try {
      write();
    } catch (error) {
      logger.error("Job result was not stored", { error, jobId: job.id });
    }
    setTimeout(() => this.pump(), 0);
  }

  private async drain(): Promise<void> {
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    if (await this.idleWithin(this.options.shutdownTimeoutMs ?? 25_000)) return;
    for (const entry of this.active.values()) entry.controller.abort();
    if (await this.idleWithin(this.options.graceMs ?? 5000)) return;
    for (const { job } of this.active.values()) this.settle(job, () => release(this.options.deps.db, job));
  }

  private async idleWithin(milliseconds: number): Promise<boolean> {
    if (this.active.size === 0) return true;
    const finished = Promise.all([...this.active.values()].map((entry) => entry.done));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const idle = await Promise.race([
      finished.then(() => true),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), milliseconds);
      }),
    ]);
    clearTimeout(timer);
    return idle;
  }
}

export function createRunner(options: RunnerOptions): Runner {
  return new JobRunner(options);
}
