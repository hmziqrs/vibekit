import type { Database } from "bun:sqlite";

import type { Runner } from "#lib/server/queue/worker.server.ts";

export interface ShutdownTarget {
  on(event: string, listener: () => void): unknown;
  exit(code: number): unknown;
}

export function registerShutdown(input: { runner: Runner; sqlite: Database; target?: ShutdownTarget }): void {
  const { runner, sqlite } = input;
  const target: ShutdownTarget = input.target ?? process;
  const close = async () => {
    await runner.stop();
    sqlite.run("PRAGMA wal_checkpoint(TRUNCATE)");
    sqlite.close(true);
    target.exit(0);
  };
  target.on("SIGTERM", () => void runner.stop());
  target.on("sveltekit:shutdown", () => void close());
}
