import { afterAll, afterEach, beforeEach, describe, expect, it, mock, spyOn } from "bun:test";

import { integration, user } from "#lib/server/db/tables/index.ts";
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

const slack = spyOn(globalThis, "fetch");

beforeEach(() => {
  db.delete(integration).run();
  pinned.mockClear();
  slack.mockReset();
  slack.mockImplementation(Object.assign(() => Promise.resolve(new Response("ok")), fetch));
});
afterEach(() => slack.mockClear());
afterAll(() => slack.mockRestore());

const DISCORD_URL = "https://discord.com/api/webhooks/test";

function connect(provider: string, metadata: Record<string, unknown> | null = null) {
  db.insert(integration)
    .values({ userId: "user-1", provider, accessToken: `${provider}-token`, metadata, scopes: [] })
    .run();
}

const slackBody = () => JSON.parse(slack.mock.calls[0]?.[1]?.body as string) as { blocks: { type: string }[] };

describe("integration dispatch", () => {
  it("dispatchToIntegrations sends to Slack and Discord", async () => {
    connect("slack");
    connect("discord", { discordWebhookUrl: DISCORD_URL });
    await dispatchToIntegrations(db, "user-1", { body: "Test body", title: "Test notification", type: "info" });
    expect(slack.mock.calls.map(([url]) => url)).toEqual(["https://slack.com/api/chat.postMessage"]);
    expect(pinned.mock.calls.map(([url]) => url)).toEqual([DISCORD_URL]);
    expect(slackBody().blocks.length).toBeGreaterThanOrEqual(2);
  });

  it("skips providers that are not Slack or Discord", async () => {
    connect("github");
    await dispatchToIntegrations(db, "user-1", { title: "Test" });
    expect(slack).not.toHaveBeenCalled();
    expect(pinned).not.toHaveBeenCalled();
  });

  it("skips Discord when metadata has no webhook URL", async () => {
    connect("discord");
    await dispatchToIntegrations(db, "user-1", { title: "Test" });
    expect(pinned).not.toHaveBeenCalled();
  });

  it("handles Slack API failure gracefully", async () => {
    connect("slack");
    slack.mockImplementation(Object.assign(() => Promise.reject(new Error("Network timeout")), fetch));
    const output = spyOn(process.stdout, "write").mockImplementation(() => true);
    await expect(dispatchToIntegrations(db, "user-1", { title: "Test" })).resolves.toBeUndefined();
    expect(output.mock.calls.join()).toContain("Slack message dispatch error");
    output.mockRestore();
  });

  it("handles no integrations gracefully", async () => {
    await dispatchToIntegrations(db, "user-1", { title: "Test" });
    expect(slack).not.toHaveBeenCalled();
    expect(pinned).not.toHaveBeenCalled();
  });

  it("formats Slack Block Kit message with header, body, and link", async () => {
    connect("slack");
    await dispatchToIntegrations(db, "user-1", {
      body: "Something happened",
      link: "https://app.example.com",
      title: "Alert",
      type: "warning",
    });
    expect(slackBody().blocks.map((block) => block.type)).toEqual(["header", "section", "section", "actions"]);
  });

  it("formats Discord embed with correct color for type", async () => {
    connect("discord", { discordWebhookUrl: DISCORD_URL });
    await dispatchToIntegrations(db, "user-1", { title: "Error alert", type: "error" });
    const sent = JSON.parse(String(pinned.mock.calls[0]?.[1].body)) as { embeds: { color: number; title: string }[] };
    expect(sent.embeds[0]?.color).toBe(0xef4444);
    expect(sent.embeds[0]?.title).toContain("Error alert");
  });
});
