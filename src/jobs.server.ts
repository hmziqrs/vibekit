import type { Database } from "bun:sqlite";

import { createDeps } from "#lib/server/deps.server.ts";
import { inflightIdle } from "#lib/server/http/inflight.server.ts";
import { bundledJobModules, type DomainJobModule } from "#lib/server/http/route-modules.server.ts";
import type { JobModule } from "#lib/server/jobs/job-module.ts";
import { platformJobs } from "#lib/server/jobs/platform-jobs.server.ts";
import { registerShutdown } from "#lib/server/queue/shutdown.server.ts";
import { createRunner, type Runner } from "#lib/server/queue/worker.server.ts";

const HANDLER_DRAIN_MS = 5000;

export function jobModules(domains: Record<string, DomainJobModule> = bundledJobModules()): JobModule[] {
  const keys = Object.keys(domains).sort();
  return [platformJobs, ...keys.flatMap((key) => domains[key]?.jobs ?? [])];
}

function drainingRunner(runner: Runner): Runner {
  return {
    start: () => runner.start(),
    stop: async () => {
      await runner.stop();
      await inflightIdle(HANDLER_DRAIN_MS);
    },
  };
}

let started = false;

export function startRuntime(): void {
  if (started) return;
  started = true;
  const deps = createDeps();
  const runner = createRunner({
    deps,
    modules: jobModules(),
    shutdownTimeoutMs: deps.env.shutdownTimeoutSeconds * 1000,
  });
  runner.start();
  const { $client } = deps.db as typeof deps.db & { $client: Database };
  registerShutdown({ runner: drainingRunner(runner), sqlite: $client });
}
