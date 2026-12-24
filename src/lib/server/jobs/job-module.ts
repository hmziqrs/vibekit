import type { Deps } from "#lib/server/deps.server.ts";

export interface JobRun {
  deps: Deps;
  jobId: string;
  payload: Record<string, unknown>;
  signal: AbortSignal;
}

export interface JobHandler {
  concurrency?: number;
  run(run: JobRun): Promise<void>;
}

export interface Schedule {
  name: string;
  everyMs: number;
  offsetMs?: number;
}

export interface JobModule {
  handlers: Record<string, JobHandler>;
  schedules?: Schedule[];
}
