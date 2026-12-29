import { afterAll, describe, expect, it } from "bun:test";

import { job } from "#lib/server/db/tables/jobs.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { jobs as systemJobs } from "#lib/domains/system/jobs.server.ts";
import { enqueueImageVariants } from "#lib/server/jobs/platform-jobs.server.ts";
import { claim, complete, enqueue, fail, PermanentJobError, release, renew } from "#lib/server/queue/queue.server.ts";
import { createRunner, tickSchedules } from "#lib/server/queue/worker.server.ts";
import { waitFor } from "#root/tests/helpers/bun-compat.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;
const byName = (name: string) =>
  db
    .select()
    .from(job)
    .all()
    .filter((row) => row.name === name);
const take = (name: string, now?: Date) => claim(db, { names: [name], owner: "test", ...(now ? { now } : {}) });

describe("queue", () => {
  it("ignores a duplicate dedupe key", () => {
    expect(enqueue(db, { name: "dedupe", payload: {}, dedupeKey: "one" })).not.toBeNull();
    expect(enqueue(db, { name: "dedupe", payload: {}, dedupeKey: "one" })).toBeNull();
    expect(byName("dedupe")).toHaveLength(1);
  });

  it("rejects stale leases after a re-claim", () => {
    enqueue(db, { name: "fence", payload: {} });
    const first = take("fence");
    expect(take("fence")).toBeUndefined();
    const second = take("fence", new Date(Date.now() + 61_000));
    expect([first?.attempts, second?.attempts, second?.fence]).toEqual([1, 2, 2]);
    const stale = { id: first?.id ?? "", fence: first?.fence ?? 0 };
    expect([renew(db, stale), complete(db, stale), release(db, stale), fail(db, stale, new Error("x"))]).toEqual([
      false,
      false,
      false,
      "stale",
    ]);
  });

  it("backs off, then goes dead with the error name and reply code only", () => {
    enqueue(db, { name: "retry", payload: {}, maxAttempts: 2 });
    const start = Date.now();
    const first = take("retry");
    if (!first) throw new Error("no job");
    const error = Object.assign(new TypeError("to a@example.test"), { responseCode: 451 });
    expect(fail(db, first, error, new Date(start))).toBe("retry");
    const delay = (byName("retry")[0]?.runAt.getTime() ?? 0) - start;
    expect(delay).toBeGreaterThanOrEqual(60_000);
    expect(delay).toBeLessThan(61_000);
    const second = take("retry", new Date(start + 62_000));
    if (!second) throw new Error("no retry");
    expect(fail(db, second, error)).toBe("dead");
    expect(byName("retry")[0]).toMatchObject({ status: "dead", lastError: "TypeError 451" });
  });

  it("never retries a permanent error", () => {
    enqueue(db, { name: "permanent", payload: {} });
    const lease = take("permanent");
    if (!lease) throw new Error("no job");
    expect(fail(db, lease, new PermanentJobError(550))).toBe("dead");
  });

  it("enqueues one job per schedule tick", () => {
    const schedules = [{ name: "tick", everyMs: 1000 }];
    tickSchedules(db, schedules, 5000);
    tickSchedules(db, schedules, 5999);
    tickSchedules(db, schedules, 6000);
    expect(byName("tick").map((row) => row.dedupeKey)).toEqual(["tick:5", "tick:6"]);
  });

  it("runs platform schedules and respects concurrency", async () => {
    expect(systemJobs.schedules?.map((entry) => entry.name)).toEqual(["cleanup.daily"]);
    let running = 0;
    let peak = 0;
    const runner = createRunner({
      deps: { db } as Deps,
      modules: [
        {
          handlers: {
            pair: {
              concurrency: 2,
              run: async () => {
                peak = Math.max(peak, ++running);
                await Bun.sleep(5);
                running--;
              },
            },
          },
        },
      ],
    });
    runner.start();
    for (let index = 0; index < 5; index++) enqueue(db, { name: "pair", payload: {} });
    await waitFor(() => expect(byName("pair").filter((row) => row.status === "done")).toHaveLength(5));
    await runner.stop();
    expect(peak).toBe(2);
  });

  it("queues image variants once and only for raster types", () => {
    expect(enqueueImageVariants(db, "a.svg", "image/svg+xml")).toBeNull();
    enqueueImageVariants(db, "a.png", "image/png");
    enqueueImageVariants(db, "a.png", "image/png");
    expect(byName("image.variants").map((row) => row.dedupeKey)).toEqual(["image.variants:a.png"]);
  });
});
