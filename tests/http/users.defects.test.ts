import {
  createKey,
  createUser,
  deps,
  ORIGIN,
  postJson,
  send,
  sessionCookie,
} from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { hashPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";

import {
  account,
  apiKey,
  comment,
  blogPost,
  job,
  newsletterSubscriber,
  notification,
  session,
  user,
  verification,
} from "#lib/server/db/tables/index.ts";

const rowOf = (id: string) => deps.db.select().from(user).where(eq(user.id, id)).get();
const emailOf = (id: string) => rowOf(id)?.email ?? "";
const mails = () => JSON.stringify(deps.db.select().from(job).all());

describe("terms", () => {
  it("A-13 stays accepted for a cookie session after the prompt is accepted", async () => {
    const cookie = sessionCookie(createUser());
    const before = await send("/api/terms/status", { headers: { cookie } });
    expect(await before.json()).toEqual({ currentVersion: "2", needsAcceptance: true });
    const accept = await send("/api/terms/accept", { method: "POST", headers: { cookie, origin: ORIGIN } });
    expect(await accept.json()).toEqual({ success: true });
    const after = await send("/api/terms/status", { headers: { cookie } });
    expect(await after.json()).toEqual({ currentVersion: "2", needsAcceptance: false });
  });
});

describe("account deletion", () => {
  it("A-27 builds the reactivation link from ORIGIN, not from the request", async () => {
    const id = createUser();
    const { authorization } = createKey(id, ["admin"]);
    const response = await send("/api/account", {
      method: "DELETE",
      headers: { authorization, origin: "https://evil.example" },
    });
    expect(response.status).toBe(200);
    expect(mails()).toContain(`${ORIGIN}/reactivate`);
    expect(mails()).not.toContain("evil.example");
  });
});

describe("account export", () => {
  it("A-28 includes comments, notifications, keys and newsletter rows without secrets", async () => {
    const id = createUser();
    const key = createKey(id, ["read:items"]);
    const postId = Bun.randomUUIDv7();
    deps.db.insert(blogPost).values({ id: postId, authorId: id, slug: postId, title: "post" }).run();
    deps.db.insert(comment).values({ authorId: id, postId, content: "my comment" }).run();
    deps.db.insert(notification).values({ userId: id, title: "my notification", type: "info" }).run();
    deps.db
      .insert(newsletterSubscriber)
      .values({ email: emailOf(id), confirmationToken: "secret-confirmation-token" })
      .run();

    const response = await send("/api/account/export", { headers: { cookie: sessionCookie(id) } });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toStartWith('attachment; filename="vibekit-export-');
    const text = await response.text();
    const data = JSON.parse(text) as Record<string, unknown[]>;
    for (const section of ["comments", "notifications", "apiKeys", "newsletter"]) {
      expect(data[section]).toHaveLength(1);
    }
    for (const section of ["notificationPreferences", "invoices", "subscriptions", "uploads"]) {
      expect(data[section]).toEqual([]);
    }
    const keyHash = deps.db.select().from(apiKey).where(eq(apiKey.id, key.id)).get()?.keyHash ?? "";
    expect(text).not.toContain(keyHash);
    expect(text).not.toContain("secret-confirmation-token");
  });
});

describe("admin PATCH status", () => {
  const patch = async (id: string, status: string) => {
    const cookie = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));
    const body = JSON.stringify({ status });
    return send(`/api/admin/users/${id}`, {
      method: "PATCH",
      body,
      headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
    });
  };

  it("b:B20 replaces a stale ban expiry on suspension and clears ban fields on reactivation", async () => {
    const id = createUser();
    deps.db
      .update(user)
      .set({ banExpiresAt: new Date(0), banReason: "old" })
      .where(eq(user.id, id))
      .run();

    expect((await patch(id, "suspended")).status).toBe(200);
    expect(rowOf(id)).toMatchObject({
      status: "suspended",
      banExpiresAt: null,
      banReason: "Account suspended by administrator.",
    });
    expect((await patch(id, "active")).status).toBe(200);
    expect(rowOf(id)).toMatchObject({ status: "active", banExpiresAt: null, banReason: null });
  });
});

describe("account lifecycle", () => {
  const sessionsOf = (id: string) => deps.db.select().from(session).where(eq(session.userId, id)).all();
  const keysOf = (id: string) => deps.db.select().from(apiKey).where(eq(apiKey.userId, id)).all();

  it("removes sessions and keys on deactivation", async () => {
    const id = createUser();
    const cookie = sessionCookie(id);
    createKey(id, ["admin"]);
    const response = await send("/api/account/deactivate", { method: "PATCH", headers: { cookie, origin: ORIGIN } });
    expect(response.status).toBe(200);
    expect(rowOf(id)?.status).toBe("deactivated");
    expect(sessionsOf(id)).toEqual([]);
    expect(keysOf(id)).toEqual([]);
  });

  const deleted = async (status: "active" | "suspended", deletedAt = new Date()) => {
    const id = createUser({ status });
    deps.db.update(user).set({ deletedAt }).where(eq(user.id, id)).run();
    deps.db
      .insert(account)
      .values({
        id: Bun.randomUUIDv7(),
        accountId: id,
        providerId: "credential",
        issuer: "local:credential",
        userId: id,
        password: await hashPassword("Correct-horse-1"),
        updatedAt: new Date(),
      })
      .run();
    return id;
  };

  const reactivate = (id: string, password: string) =>
    postJson("/api/account/reactivate", { email: emailOf(id), password });

  it("reactivates a deleted account with the right password only", async () => {
    const id = await deleted("active");
    expect((await reactivate(id, "wrong")).status).toBe(400);
    expect((await reactivate(id, "Correct-horse-1")).status).toBe(200);
    expect(rowOf(id)).toMatchObject({ deletedAt: null, status: "active" });
  });

  it("does not lift a suspension by reactivating", async () => {
    const id = await deleted("suspended");
    expect((await reactivate(id, "Correct-horse-1")).status).toBe(200);
    expect(rowOf(id)).toMatchObject({ deletedAt: null, status: "suspended" });
  });

  it("refuses reactivation after 30 days", async () => {
    const id = await deleted("active", new Date(Date.now() - 31 * 24 * 60 * 60 * 1000));
    expect((await reactivate(id, "Correct-horse-1")).status).toBe(400);
  });

  it("A-29 lists and revokes only the caller's Better Auth trusted devices", async () => {
    const id = createUser();
    const other = createUser();
    const trust = (value: string) => {
      const row = { id: Bun.randomUUIDv7(), identifier: `trust-device-${Bun.randomUUIDv7()}`, value };
      deps.db
        .insert(verification)
        .values({ ...row, expiresAt: new Date(Date.now() + 60_000) })
        .run();
      return row.id;
    };
    const mine = trust(id);
    trust(id);
    const theirs = trust(other);
    const cookie = sessionCookie(id);
    const headers = { cookie, origin: ORIGIN };

    const list = await send("/api/trusted-devices", { headers: { cookie } });
    expect(((await list.json()) as { devices: unknown[] }).devices).toHaveLength(2);
    await send(`/api/trusted-devices/${theirs}`, { method: "DELETE", headers });
    await send(`/api/trusted-devices/${mine}`, { method: "DELETE", headers });
    const rest = await send("/api/trusted-devices", { method: "DELETE", headers });
    expect(await rest.json()).toEqual({ count: 1 });
    expect(deps.db.select().from(verification).where(eq(verification.id, theirs)).all()).toHaveLength(1);
  });
});
