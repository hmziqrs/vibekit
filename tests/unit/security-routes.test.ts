import { createKey, createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { uploadAvatar } from "#lib/domains/media/uploads.server.ts";
import { resolveRedirectUrl } from "#lib/domains/billing/stripe.server.ts";
import { pushSubscription } from "#lib/server/db/tables/index.ts";
import { getUserPushSubscriptions } from "#lib/domains/notifications/push.server.ts";

async function call(userId: string, path: string, method = "GET", body?: unknown) {
  const text = body === undefined ? "" : JSON.stringify(body);
  return send(path, {
    method,
    ...(text ? { body: text } : {}),
    headers: {
      cookie: sessionCookie(userId),
      origin: ORIGIN,
      ...(method === "GET" ? {} : { "content-length": String(Buffer.byteLength(text)) }),
      ...(text ? { "content-type": "application/json" } : {}),
    },
  });
}

function addSubscription(userId: string): string {
  const endpoint = `https://push.example.com/sub/${Bun.randomUUIDv7()}`;
  deps.db.insert(pushSubscription).values({ userId, endpoint, auth: "a", p256dh: "k" }).run();
  return endpoint;
}

describe("push unsubscribe ownership", () => {
  const unsubscribe = (userId: string, endpoint: string) => call(userId, "/api/push/unsubscribe", "POST", { endpoint });

  it("lets the owner unsubscribe and nobody else", async () => {
    const owner = createUser();
    const endpoint = addSubscription(owner);

    expect((await unsubscribe(createUser(), endpoint)).status).toBe(404);
    expect(await getUserPushSubscriptions(deps.db, owner)).toHaveLength(1);
    expect((await unsubscribe(owner, endpoint)).status).toBe(200);
    expect(await getUserPushSubscriptions(deps.db, owner)).toEqual([]);
  });

  it("lists only the caller's subscriptions", async () => {
    const owner = createUser();
    const endpoint = addSubscription(owner);
    addSubscription(createUser());

    const response = await call(owner, "/api/push/subscriptions");

    expect(await response.json()).toMatchObject({ subscriptions: [{ endpoint }] });
  });

  it("returns an empty list for a user with no subscriptions", async () => {
    const response = await call(createUser(), "/api/push/subscriptions");

    expect(await response.json()).toEqual({ subscriptions: [] });
  });
});

describe("billing return URL validation", () => {
  const origin = "https://vibekit.link";

  it("accepts a relative path", () => {
    expect(resolveRedirectUrl("/app/settings/billing", origin)).toBe(`${origin}/app/settings/billing`);
  });

  it("accepts a same-origin URL", () => {
    expect(resolveRedirectUrl(`${origin}/settings`, origin)).toBe(`${origin}/settings`);
  });

  it.each([
    ["an external URL", "https://evil.example/phishing"],
    ["a javascript: URL", "javascript:alert(1)"],
    ["a protocol-relative URL", "//evil.example/phishing"],
  ])("refuses %s", (_case, url) => {
    expect(resolveRedirectUrl(url, origin)).toBeNull();
  });
});

describe("media key path validation", () => {
  const admin = createUser({ role: "admin", twoFactorEnabled: true });

  async function remove(key: string): Promise<number> {
    return (await call(admin, `/api/blog/media/${encodeURIComponent(key)}`, "DELETE")).status;
  }

  async function stored(key: string) {
    await deps.storage.put(key, new Uint8Array([1]));
    return key;
  }

  it("deletes a valid blog media key", async () => {
    const key = await stored("blog/images/photo.jpg");

    expect(await remove(key)).toBe(200);
    expect(await deps.storage.read(key)).toBeNull();
  });

  it("lets only admins delete a key outside blog/", async () => {
    const key = await stored("avatars/user-1.jpg");

    const refused = await call(createUser(), `/api/blog/media/${encodeURIComponent(key)}`, "DELETE");

    expect(refused.status).toBe(403);
    expect(await deps.storage.read(key)).not.toBeNull();
  });

  it("refuses path traversal", async () => {
    expect(await remove("blog/../../etc/passwd")).toBe(400);
  });

  it("refuses an encoded path traversal", async () => {
    expect(await remove("blog/..%2F..%2Fetc")).toBe(400);
  });

  it("accepts a nested blog path", async () => {
    expect(await remove(await stored("blog/posts/2024/header.png"))).toBe(200);
  });
});

describe("avatar extension sanitization", () => {
  const png = Uint8Array.fromBase64(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWmMIQAAAABJRU5ErkJggg==",
  );
  const upload = (name: string) =>
    uploadAvatar({ db: deps.db, storage: deps.storage }, createUser(), new File([png], name, { type: "image/png" }));

  it.each([
    "photo.jpg",
    "photo.jpeg",
    "photo.png",
    "photo.webp",
    "image.php",
    "icon.svg",
    "payload.exe",
    "image.php.jpg",
    "photo.JPG",
    "photo",
  ])("takes the extension from the content, not from the name %s", async (name) => {
    expect(await upload(name)).toMatch(/^\/cdn\/blog\/avatars\/[0-9a-f-]+\.png$/);
  });
});

describe("api key ownership", () => {
  const revoke = (userId: string, id: string) => call(userId, `/api/api-keys/${id}/revoke`, "POST");

  it("lets the owner act on a key", async () => {
    const owner = createUser();
    const key = createKey(owner, ["read:items"]);

    expect((await revoke(owner, key.id)).status).toBe(200);
  });

  it("hides another user's key", async () => {
    const key = createKey(createUser(), ["read:items"]);
    const other = createUser();

    expect((await revoke(other, key.id)).status).toBe(404);
  });

  it("answers 404 when the user has no keys", async () => {
    const response = await revoke(createUser(), Bun.randomUUIDv7());

    expect(response.status).toBe(404);
  });
});
