import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import {
  createApiKey,
  deleteApiKey,
  getApiKeyUsage,
  hashKey,
  hasScope,
  listApiKeys,
  logApiKeyUsage,
  revokeApiKey,
  rotateApiKey,
  touchApiKey,
  updateApiKey,
  validateApiKey,
} from "#lib/server/api-keys.ts";
import { apiKey, user } from "#lib/server/db/tables/index.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

const INPUT = { name: "My Key", scopes: ["read:items"] };

async function setup(input: Parameters<typeof createApiKey>[2] = INPUT) {
  const db = createTestDb();
  db.insert(user).values({ id: "user-1", name: "A", email: "a@example.com" }).run();
  const created = await createApiKey(db, "user-1", input);
  const row = () => db.select().from(apiKey).where(eq(apiKey.id, created.id)).get();
  return { db, created, row };
}

describe("createApiKey", () => {
  it("returns the full key once with its prefix and scopes", async () => {
    const { created } = await setup();
    expect(created.key).toMatch(/^vk_live_[0-9a-f]{48}$/);
    expect(created.keyPrefix).toBe(created.key.slice(0, 12));
    expect(created.name).toBe("My Key");
    expect(created.scopes).toEqual(["read:items"]);
  });

  it("stores the key hash, not the plaintext", async () => {
    const { created, row } = await setup();
    expect(row()?.keyHash).toBe(await hashKey(created.key));
    expect(JSON.stringify(row())).not.toContain(created.key);
  });

  it("stores the optional expiry and rate limit", async () => {
    const expiresAt = Date.now() + 86_400_000;
    const { row } = await setup({ name: "Temp", scopes: ["admin"], expiresAt, rateLimit: 100 });
    expect(row()?.rateLimit).toBe(100);
    expect(row()?.expiresAt?.getTime()).toBeGreaterThan(Date.now());
  });
});

describe("validateApiKey", () => {
  it("returns key data for a valid key", async () => {
    const { db, created } = await setup();
    expect(await validateApiKey(db, created.key)).toMatchObject({
      id: created.id,
      name: "My Key",
      scopes: ["read:items"],
      userId: "user-1",
    });
  });

  it("returns null for an unknown key", async () => {
    const { db } = await setup();
    expect(await validateApiKey(db, "vk_live_nonexistent")).toBeNull();
  });

  it("returns null for an expired key", async () => {
    const { db, created } = await setup({ ...INPUT, expiresAt: Date.UTC(2020, 0, 1) });
    expect(await validateApiKey(db, created.key)).toBeNull();
  });
});

describe("usage", () => {
  it("counts a use and records its time", async () => {
    const { db, created, row } = await setup();
    await touchApiKey(db, created.id);
    await touchApiKey(db, created.id);
    expect(row()?.requestCount).toBe(2);
    expect(row()?.lastUsedAt).toBeInstanceOf(Date);
  });

  it("writes a usage log entry", async () => {
    const { db, created } = await setup();
    await logApiKeyUsage(db, { apiKeyId: created.id, endpoint: "/api/items", method: "GET", statusCode: 200 });
    expect(await getApiKeyUsage(db, created.id)).toMatchObject([{ ipAddress: null, userAgent: null }]);
  });

  it("keeps the optional address and agent", async () => {
    const { db, created } = await setup();
    await logApiKeyUsage(db, {
      apiKeyId: created.id,
      endpoint: "/api/items",
      ipAddress: "1.2.3.4",
      method: "POST",
      statusCode: 201,
      userAgent: "Mozilla/5.0",
    });
    expect(await getApiKeyUsage(db, created.id)).toMatchObject([{ ipAddress: "1.2.3.4", userAgent: "Mozilla/5.0" }]);
  });

  it("returns the logs of one key", async () => {
    const { db, created } = await setup();
    const other = await createApiKey(db, "user-1", INPUT);
    for (const [apiKeyId, method] of [
      [created.id, "GET"],
      [created.id, "POST"],
      [other.id, "GET"],
    ] as const) {
      await logApiKeyUsage(db, { apiKeyId, endpoint: "/api/items", method, statusCode: 200 });
    }
    expect(await getApiKeyUsage(db, created.id)).toHaveLength(2);
  });
});

describe("management", () => {
  it("lists the keys of the user without their hashes", async () => {
    const { db } = await setup();
    await createApiKey(db, "user-1", { ...INPUT, name: "Key 2" });
    const keys = await listApiKeys(db, "user-1");
    expect(keys).toHaveLength(2);
    expect(keys.every((key) => !("keyHash" in key))).toBe(true);
  });

  it("rotates to a new key and retires the old one once the new one is used", async () => {
    const { db, created } = await setup();
    const rotated = await rotateApiKey(db, created.id, "user-1");
    expect(rotated?.id).toBe(created.id);
    expect(await validateApiKey(db, created.key)).toMatchObject({ id: created.id });
    expect(await validateApiKey(db, rotated?.key ?? "")).toMatchObject({ id: created.id });
    expect(await validateApiKey(db, created.key)).toBeNull();
  });

  it("rotates nothing for an unknown key", async () => {
    const { db } = await setup();
    expect(await rotateApiKey(db, "missing", "user-1")).toBeNull();
  });

  it("revokes a key once", async () => {
    const { db, created, row } = await setup();
    expect(await revokeApiKey(db, created.id, "user-1")).toBe(true);
    expect(row()?.revokedAt).toBeInstanceOf(Date);
    expect(await revokeApiKey(db, created.id, "user-1")).toBe(false);
  });

  it("deletes the key of its owner only", async () => {
    const { db, created, row } = await setup();
    await deleteApiKey(db, created.id, "someone-else");
    expect(row()).toBeDefined();
    await deleteApiKey(db, created.id, "user-1");
    expect(row()).toBeUndefined();
  });

  it("updates the name", async () => {
    const { db, created, row } = await setup();
    await updateApiKey(db, created.id, "user-1", { name: "New Name" });
    expect(row()?.name).toBe("New Name");
  });

  it("updates the rate limit", async () => {
    const { db, created, row } = await setup();
    await updateApiKey(db, created.id, "user-1", { rateLimit: 100 });
    expect(row()?.rateLimit).toBe(100);
  });

  it("changes nothing for an empty update", async () => {
    const { db, created, row } = await setup();
    const before = row();
    await updateApiKey(db, created.id, "user-1", {});
    expect(row()).toEqual(before);
  });
});

describe("hasScope", () => {
  it("admin scope grants access to everything", () => {
    for (const scope of ["read:items", "write:items", "delete:users"]) {
      expect(hasScope(["admin"], scope)).toBe(true);
    }
  });

  it("exact scope match grants access", () => {
    expect(hasScope(["read:items"], "read:items")).toBe(true);
  });

  it("write scope implies read for same resource", () => {
    expect(hasScope(["write:items"], "read:items")).toBe(true);
  });

  it("write scope does not imply write for different resource", () => {
    expect(hasScope(["write:items"], "write:users")).toBe(false);
  });

  it("no matching scope denies access", () => {
    expect(hasScope(["read:items"], "write:items")).toBe(false);
    expect(hasScope(["read:items"], "read:users")).toBe(false);
  });
});
