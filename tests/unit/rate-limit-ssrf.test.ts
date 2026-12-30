import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, mock, setSystemTime, spyOn } from "bun:test";

import { integration, notification, notificationPreference, user } from "#lib/server/db/tables/index.ts";
import { checkRateLimit } from "#lib/server/http/rate-limit.server.ts";
import type { SafeFetchInit } from "#lib/server/http/safe-fetch.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

process.env["BETTER_AUTH_SECRET"] = "test-secret-for-encryption-min-32-chars!!";

const pinned = mock((_url: string, _init: SafeFetchInit) => Promise.resolve(new Response("ok")));
await mock.module("#lib/server/http/safe-fetch.server.ts", () => ({ safeFetch: pinned }));
const { dispatchToIntegrations } = await import("#lib/domains/integrations/dispatch.server.ts");

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const { db } = temporary;
db.insert(user).values({ id: "user-1", name: "U", email: "u@example.test" }).run();
const output = spyOn(process.stdout, "write");

beforeEach(() => {
  db.delete(integration).run();
  pinned.mockClear();
});

afterEach(() => {
  setSystemTime();
});
afterAll(() => output.mockRestore());

describe("rate limiter atomic upsert", () => {
  const hit = (key: string) => checkRateLimit(db, { key, limit: 20, windowMs: 60_000 });
  const at = (seconds: number) => setSystemTime(new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)));

  it("creates a new entry when none exists", () => {
    at(1);

    expect(hit("fresh")).toMatchObject({ remaining: 19, retryAfterSeconds: 60 });
  });

  it("increments the count while the window is active", () => {
    at(1);
    hit("active");
    at(5);

    expect(hit("active")).toMatchObject({ remaining: 18, retryAfterSeconds: 56 });
  });

  it("starts again at 1 when the window expired", () => {
    at(1);
    for (let count = 0; count < 25; count++) hit("expired");
    at(62);

    expect(hit("expired")).toMatchObject({ allowed: true, remaining: 19, retryAfterSeconds: 60 });
  });

  it("counts two requests at the edge of the limit separately", () => {
    at(1);
    for (let count = 0; count < 19; count++) hit("edge");

    expect(hit("edge").allowed).toBe(true);
    expect(hit("edge").allowed).toBe(false);
  });
});

describe("Discord webhook URL validation", () => {
  async function posted(url: string): Promise<string[]> {
    db.insert(integration)
      .values({
        userId: "user-1",
        provider: "discord",
        accessToken: "t",
        metadata: { discordWebhookUrl: url },
        scopes: [],
      })
      .run();
    await dispatchToIntegrations(db, "user-1", { title: "Test" });
    return pinned.mock.calls.map(([target]) => target);
  }

  it.each(["https://discord.com/api/webhooks/123/token", "https://discordapp.com/api/webhooks/456/token"])(
    "posts to %s",
    async (url) => {
      expect(await posted(url)).toEqual([url]);
    },
  );

  it.each([
    ["localhost", "https://localhost/webhook"],
    ["plain HTTP", "http://discord.com/api/webhooks/123/token"],
    ["another domain", "https://evil.example/webhook"],
    ["a look-alike domain", "https://discord.com.evil.example/webhook"],
    ["a cloud metadata address", "https://169.254.169.254/latest/meta-data/"],
    ["a malformed URL", "not-a-url"],
  ])("does not post to %s", async (_case, url) => {
    expect(await posted(url)).toEqual([]);
  });
});

describe("notification tables", () => {
  const columns = (table: string) =>
    db.all<{ name: string }>(sql.raw(`SELECT name FROM pragma_table_info('${table}')`)).map((row) => row.name);

  it("stores who a notification is for and whether it was read or archived", () => {
    for (const column of ["user_id", "archived_at", "read_at", "created_at"]) {
      expect(columns("notification")).toContain(column);
    }
    db.insert(notification).values({ userId: "user-1", type: "info", title: "T" }).run();
    expect(db.select().from(notification).get()).toMatchObject({ userId: "user-1", archivedAt: null, readAt: null });
  });

  it("supports a push channel preference", () => {
    db.insert(notificationPreference).values({ userId: "user-1", type: "system", channel: "push" }).run();

    expect(db.select().from(notificationPreference).get()).toMatchObject({ channel: "push", enabled: true });
  });
});
