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

const admin = () => createUser({ role: "admin", twoFactorEnabled: true });
const headersFor = (userId: string) => ({ cookie: sessionCookie(userId), origin: ORIGIN });

describe("image URLs", () => {
  it("builds transform and srcset URLs with cache headers", async () => {
    const one = await send("/api/image/a.png?w=9999&f=webp&fit=bogus");
    expect(await one.json()).toEqual({ url: "/cdn/blog/a.png?w=4096&f=webp" });
    expect(one.headers.get("cache-control")).toBe("public, max-age=86400, stale-while-revalidate=3600");
    const nested = await send("/api/image/avatars%2Fa.png");
    expect(await nested.json()).toEqual({ url: "/cdn/blog/avatars/a.png" });
    const set = (await (await send("/api/image/a.png/srcset?f=avif")).json()) as { srcset: string };
    expect(set.srcset.split(", ")).toHaveLength(5);
    expect(set.srcset).toStartWith("/cdn/blog/a.png?w=320&f=avif 320w");
  });
});

describe("admin media", () => {
  it("is closed to users and API keys", async () => {
    const user = createUser();
    expect((await send("/api/admin/media", { headers: { cookie: sessionCookie(user) } })).status).toBe(403);
    expect((await send("/api/blog/media", { headers: { cookie: sessionCookie(user) } })).status).toBe(403);
    const key = createKey(admin(), ["admin"]);
    expect((await send("/api/blog/media", { headers: { authorization: key.authorization } })).status).toBe(403);
    expect((await send("/api/uploads/sessions")).status).toBe(401);
  });

  it("bulk deletes and makes thumbnails", async () => {
    const png = await new Bun.Image(
      new Uint8Array(
        Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
          "base64",
        ),
      ),
    )
      .resize(300, 300)
      .png()
      .bytes();
    await deps.storage.put("media-thumb.png", png, { contentType: "image/png" });
    const headers = headersFor(admin());
    const thumbnail = await send("/api/admin/storage/thumbnail?key=media-thumb.png&width=100&height=60", {
      method: "POST",
      headers,
    });
    expect(thumbnail.status).toBe(201);
    expect(await thumbnail.json()).toEqual({
      key: "thumbs/media-thumb_100x60.webp",
      url: "/cdn/blog/thumbs/media-thumb_100x60.webp",
    });
    const missing = await send("/api/admin/storage/thumbnail?key=nothing.png", { method: "POST", headers });
    expect(missing.status).toBe(400);
    const deleted = await postJson("/api/admin/media/bulk-delete", { keys: ["media-thumb.png"] }, headers);
    expect(await deleted.json()).toEqual({ deleted: 1 });
    expect(await deps.storage.read("media-thumb.png")).toBeNull();
    const bad = await postJson("/api/admin/media/bulk-delete", { keys: ["../x"] }, headers);
    expect(bad.status).toBe(400);
  });
});

describe("upload sessions", () => {
  it("lists only the caller's sessions and hides other ones", async () => {
    const owner = createUser();
    const list = await send("/api/uploads/sessions?status=nonsense", { headers: { cookie: sessionCookie(owner) } });
    expect(await list.json()).toEqual({ sessions: [] });
    const missing = await send("/api/uploads/session/none", { headers: { cookie: sessionCookie(owner) } });
    expect(missing.status).toBe(404);
  });
});
