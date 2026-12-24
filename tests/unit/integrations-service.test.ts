import { beforeEach, describe, expect, it, spyOn } from "bun:test";
import { eq } from "drizzle-orm";

import { decryptToken } from "#lib/server/crypto.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { integration, organization, user } from "#lib/server/db/tables/index.ts";
import {
  checkIntegrationHealth,
  createIntegration,
  disconnectIntegration,
  getIntegration,
  listAllIntegrations,
  listIntegrations,
  updateIntegrationTokens,
} from "#lib/server/integrations/service.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

process.env["BETTER_AUTH_SECRET"] = "test-secret-for-encryption-min-32-chars!!";

let db: Db;
let remove: () => void;

beforeEach(() => {
  remove?.();
  ({ db, remove } = temporaryDatabase());
  for (const id of ["user-1", "user-2"]) {
    db.insert(user)
      .values({ id, name: id, email: `${id}@example.test` })
      .run();
  }
  db.insert(organization).values({ id: "org-1", name: "Org", slug: "org", ownerId: "user-1" }).run();
});

const connect = (overrides: Partial<Parameters<typeof createIntegration>[1]> = {}) =>
  createIntegration(db, { accessToken: "token", provider: "github", scopes: ["repo"], userId: "user-1", ...overrides });

const stored = (id: string) => {
  const row = db.select().from(integration).where(eq(integration.id, id)).get();
  if (!row) throw new Error("no integration");
  return row;
};

const answer = (response: Response) =>
  spyOn(globalThis, "fetch").mockImplementation(Object.assign(() => Promise.resolve(response), fetch));

describe("createIntegration", () => {
  it("stores the connection with an encrypted token", async () => {
    const result = await connect({ accessToken: "ghp_test123", scopes: ["repo", "user"] });
    const row = stored(result.id);
    expect(result.provider).toBe("github");
    expect(row).toMatchObject({ provider: "github", scopes: ["repo", "user"], status: "active", userId: "user-1" });
    expect(row.accessToken).not.toContain("ghp_test123");
    expect(await decryptToken(row.accessToken)).toBe("ghp_test123");
  });

  it("accepts optional fields", async () => {
    const expiresAt = new Date("2026-12-01T00:00:00Z");
    const { id } = await connect({
      expiresAt,
      externalAccountId: "T12345",
      metadata: { teamName: "My Team" },
      organizationId: "org-1",
      provider: "slack",
      refreshToken: "refresh-123",
    });
    const row = stored(id);
    expect(row).toMatchObject({ tokenExpiresAt: expiresAt, externalAccountId: "T12345", organizationId: "org-1" });
    expect(await decryptToken(String(row.refreshToken))).toBe("refresh-123");
  });
});

describe("disconnectIntegration", () => {
  it("sets status to disconnected and erases the tokens", async () => {
    const { id } = await connect({ refreshToken: "r" });
    expect(await disconnectIntegration(db, id, "user-1")).toEqual({ id });
    const row = stored(id);
    expect(row).toMatchObject({ status: "disconnected", refreshToken: null });
    expect(await decryptToken(row.accessToken)).toBe("");
    expect(await listIntegrations(db, "user-1")).toEqual([]);
  });

  it("returns null for another user's integration", async () => {
    const { id } = await connect();
    expect(await disconnectIntegration(db, id, "user-2")).toBeNull();
    expect(stored(id).status).toBe("active");
  });
});

describe("updateIntegrationTokens", () => {
  it("updates token fields and sets status to active", async () => {
    const { id } = await connect();
    await disconnectIntegration(db, id, "user-1");
    const expiresAt = new Date("2027-01-01T00:00:00Z");
    await updateIntegrationTokens(db, id, { accessToken: "new-token", expiresAt, refreshToken: "new-refresh" });
    const row = stored(id);
    expect(row).toMatchObject({ tokenExpiresAt: expiresAt, status: "active" });
    expect(row.lastSyncedAt).toBeInstanceOf(Date);
    expect(await decryptToken(row.accessToken)).toBe("new-token");
    expect(await decryptToken(String(row.refreshToken))).toBe("new-refresh");
  });
});

describe("getIntegration", () => {
  it("returns the owner's integration", async () => {
    const { id } = await connect();
    expect(await getIntegration(db, id, "user-1")).toMatchObject({ id, provider: "github" });
  });

  it("returns null when not found or not owned", async () => {
    const { id } = await connect();
    expect(await getIntegration(db, "int-missing", "user-1")).toBeNull();
    expect(await getIntegration(db, id, "user-2")).toBeNull();
  });
});

describe("checkIntegrationHealth", () => {
  const future = new Date("2099-01-01T00:00:00Z");

  it("returns active status for valid integration", async () => {
    const { id } = await connect({ expiresAt: future });
    const spy = answer(Response.json({ ok: true }));
    expect(await checkIntegrationHealth(db, id)).toEqual({ id, provider: "github", status: "active" });
    spy.mockRestore();
  });

  it("returns expired status when token is expired", async () => {
    const { id } = await connect({ expiresAt: new Date("2020-01-01T00:00:00Z"), provider: "slack" });
    expect((await checkIntegrationHealth(db, id))?.status).toBe("expired");
    expect(stored(id).status).toBe("expired");
  });

  it("returns error status when provider ping fails", async () => {
    const { id } = await connect({ expiresAt: future });
    const spy = answer(new Response(null, { status: 401 }));
    expect((await checkIntegrationHealth(db, id))?.status).toBe("error");
    spy.mockRestore();
  });

  it("returns null when integration not found", async () => {
    expect(await checkIntegrationHealth(db, "int-missing")).toBeNull();
  });
});

describe("listAllIntegrations", () => {
  it("returns every user's integrations", async () => {
    await connect();
    await connect({ userId: "user-2" });
    expect(await listAllIntegrations(db)).toHaveLength(2);
  });

  it("applies provider, status and limit filters", async () => {
    await connect();
    await connect();
    await connect({ provider: "slack" });
    expect(await listAllIntegrations(db, { provider: "github", status: "active" })).toHaveLength(2);
    expect(await listAllIntegrations(db, { limit: 1, provider: "github" })).toHaveLength(1);
    expect(await listAllIntegrations(db, { status: "disconnected" })).toEqual([]);
  });
});
