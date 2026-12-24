import { afterAll, describe, expect, it, spyOn } from "bun:test";
import { EventEmitter } from "node:events";

import { Database } from "bun:sqlite";

import { job } from "#lib/server/db/tables/jobs.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import type { JobHandler } from "#lib/server/jobs/job-module.ts";
import { createLogger } from "#lib/server/logger.ts";
import { enqueue } from "#lib/server/queue/queue.server.ts";
import { registerShutdown } from "#lib/server/queue/shutdown.server.ts";
import { createRunner } from "#lib/server/queue/worker.server.ts";
import { waitFor } from "#root/tests/helpers/bun-compat.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);

function start(name: string, handler: JobHandler) {
  const runner = createRunner({
    deps: { db: temporary.db } as Deps,
    modules: [{ handlers: { [name]: handler } }],
    shutdownTimeoutMs: 20,
    graceMs: 20,
    pollMs: 5,
  });
  runner.start();
  return runner;
}

const stored = (name: string) =>
  temporary.db
    .select()
    .from(job)
    .all()
    .find((row) => row.name === name);

describe("drain", () => {
  it("resolves at once with no running job", async () => {
    const runner = start("idle", { run: () => Promise.resolve() });
    const before = performance.now();
    await runner.stop();
    expect(performance.now() - before).toBeLessThan(15);
  });

  it("lets a running job finish and claims nothing more", async () => {
    let started = false;
    const runner = start("quick", {
      run: async () => {
        started = true;
        await Bun.sleep(5);
      },
    });
    enqueue(temporary.db, { name: "quick", payload: {} });
    await waitFor(() => expect(started).toBe(true));
    const stopping = runner.stop();
    const late = enqueue(temporary.db, { name: "quick", payload: {} });
    await stopping;
    const rows = temporary.db.select().from(job).all();
    expect(rows.find((row) => row.id === late)?.status).toBe("queued");
    expect(rows.filter((row) => row.name === "quick" && row.status === "done")).toHaveLength(1);
  });

  it("aborts a slow job and releases its lease without using an attempt", async () => {
    let signal: AbortSignal | undefined;
    const runner = start("slow", {
      run: (run) => {
        signal = run.signal;
        return new Promise(() => {});
      },
    });
    enqueue(temporary.db, { name: "slow", payload: {} });
    await waitFor(() => expect(signal).toBeDefined());
    await runner.stop();
    expect(signal?.aborted).toBe(true);
    expect(stored("slow")).toMatchObject({ status: "queued", attempts: 0, leaseOwner: null });
  });

  it("checkpoints, closes and exits on sveltekit:shutdown", async () => {
    const target = Object.assign(new EventEmitter(), { codes: [] as number[] });
    const sqlite = new Database(temporary.directory.path("drain.db"), { create: true });
    let stops = 0;
    registerShutdown({
      runner: { start: () => {}, stop: () => Promise.resolve(void stops++) },
      sqlite,
      target: Object.assign(target, { exit: (code: number) => target.codes.push(code) }),
    });
    target.emit("SIGTERM");
    expect(stops).toBe(1);
    target.emit("sveltekit:shutdown");
    await waitFor(() => expect(target.codes).toEqual([0]));
    expect(() => sqlite.query("SELECT 1").get()).toThrow();
  });

  it("writes log entries to stdout", () => {
    const write = spyOn(process.stdout, "write").mockImplementation(() => true);
    createLogger("drain").info("stopped");
    const [line] = write.mock.calls.map((call) => String(call[0]));
    write.mockRestore();
    expect(line).toEndWith("INFO [drain] stopped\n");
  });
});
