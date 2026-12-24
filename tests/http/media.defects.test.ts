import { createUser, deps, errorOf, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { job, uploadSession, user } from "#lib/server/db/tables/index.ts";

const { handle } = await import("#src/hooks.server.ts");

process.env["CHUNK_TEMP_DIR"] = mkdtempSync(join(tmpdir(), "vibekit-chunks-"));

const PNG = new Uint8Array(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  ),
);
const CHUNK = 1_048_576;

type Hop = { event: unknown; resolve: (event: unknown) => Promise<Response> };

async function upload(path: string, routeFile: string, userId: string, init: RequestInit, params = {}) {
  const module = (await import(`#src/routes/api/${routeFile}/+server.ts`)) as {
    POST: (event: unknown) => Promise<Response>;
  };
  const request = new Request(`${ORIGIN}${path}`, {
    method: "POST",
    ...init,
    headers: { cookie: sessionCookie(userId), origin: ORIGIN, ...(init.headers as Record<string, string>) },
  });
  const cookies = { set: () => {}, get: () => {}, getAll: () => [], delete: () => {}, serialize: () => "" };
  const event = {
    request,
    url: new URL(request.url),
    params,
    route: { id: null },
    locals: {},
    cookies,
    getClientAddress: () => "203.0.113.10",
  };
  return (handle as unknown as (hop: Hop) => Promise<Response>)({ event, resolve: (next) => module.POST(next) });
}

async function multipart(field: string, file: File): Promise<RequestInit> {
  const form = new FormData();
  form.set(field, file);
  const encoded = new Response(form);
  const body = await encoded.arrayBuffer();
  return {
    body,
    headers: { "content-type": encoded.headers.get("content-type") ?? "", "content-length": String(body.byteLength) },
  };
}

const bytesInit = (body: Uint8Array<ArrayBuffer>): RequestInit => ({
  body,
  headers: { "content-type": "application/octet-stream", "content-length": String(body.byteLength) },
});

async function openSession(userId: string, file: { fileName: string; fileType: string; fileSize: number }) {
  const body = JSON.stringify({ chunkSize: CHUNK, ...file });
  const response = await upload("/api/uploads/session", "uploads/session", userId, {
    body,
    headers: { "content-type": "application/json", "content-length": String(Buffer.byteLength(body)) },
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

function sendChunk(userId: string, id: string, index: string | number, bytes: Uint8Array<ArrayBuffer>) {
  const path = `/api/uploads/session/${id}/chunk?index=${index}`;
  return upload(path, "uploads/session/[id]/chunk", userId, bytesInit(bytes), { id });
}

function complete(userId: string, id: string) {
  const path = `/api/uploads/session/${id}/complete`;
  return upload(path, "uploads/session/[id]/complete", userId, {}, { id });
}

async function chunked(userId: string, fileName: string, fileType: string, bytes: Uint8Array<ArrayBuffer>) {
  const id = await openSession(userId, { fileName, fileType, fileSize: bytes.length });
  expect((await sendChunk(userId, id, 0, bytes)).status).toBe(200);
  return { id, response: await complete(userId, id) };
}

const post = (userId: string, path: string) =>
  send(path, { method: "POST", headers: { cookie: sessionCookie(userId), origin: ORIGIN } });

const admin = () => createUser({ role: "admin", twoFactorEnabled: true });
const imageOf = (id: string) => deps.db.select({ image: user.image }).from(user).where(eq(user.id, id)).get()?.image;

describe("chunked uploads", () => {
  it("A-11 refuses HTML and never stores a declared type the bytes do not have", async () => {
    const owner = createUser();
    const html = new TextEncoder().encode("<!DOCTYPE html><script>alert(1)</script>");
    const refused = await chunked(owner, "evil.html", "text/html", html);
    expect(refused.response.status).toBe(400);
    expect((await deps.storage.list()).items.filter((item) => item.key.endsWith(".html"))).toEqual([]);

    const unknown = await chunked(owner, "notes.pdf", "application/pdf", new TextEncoder().encode("%PDF-1.7 text"));
    const { key } = (await unknown.response.json()) as { key: string };
    expect((await deps.storage.read(key))?.contentType).toBe("application/octet-stream");

    const mislabelled = await chunked(owner, "page.txt", "text/plain", PNG);
    const stored = (await mislabelled.response.json()) as { key: string };
    expect(stored.key).toEndWith(".png");
    expect((await deps.storage.read(stored.key))?.contentType).toBe("image/png");
  });

  it("A-12 rejects an index outside 0 to totalChunks minus 1 and stores nothing", async () => {
    const owner = createUser();
    const id = await openSession(owner, { fileName: "a.bin", fileType: "application/zip", fileSize: 2 * CHUNK });
    for (const index of ["2", "150", "-1", "1.5", "x", ""]) {
      const response = await sendChunk(owner, id, index, new Uint8Array(10));
      expect(response.status).toBe(400);
      expect((await errorOf(response)).code).toBe("bad_request");
    }
    const session = deps.db.select().from(uploadSession).where(eq(uploadSession.id, id)).get();
    expect(session?.receivedChunks).toEqual([]);
  });

  it("A-12 keeps every chunk sent in parallel, then checks the assembled size", async () => {
    const owner = createUser();
    const id = await openSession(owner, { fileName: "a.bin", fileType: "application/zip", fileSize: 4 * CHUNK });
    await Promise.all([0, 1, 2, 3].map((index) => sendChunk(owner, id, index, new Uint8Array(10))));
    const session = deps.db.select().from(uploadSession).where(eq(uploadSession.id, id)).get();
    expect(session?.receivedChunks).toEqual([0, 1, 2, 3]);
    expect((await complete(owner, id)).status).toBe(400);
  });

  it("A-12 refuses a chunk for an expired session", async () => {
    const owner = createUser();
    const id = await openSession(owner, { fileName: "a.bin", fileType: "application/zip", fileSize: CHUNK });
    deps.db
      .update(uploadSession)
      .set({ expiresAt: new Date(0) })
      .where(eq(uploadSession.id, id))
      .run();
    const response = await sendChunk(owner, id, 0, new Uint8Array(10));
    expect(response.status).toBe(410);
  });

  it("A-25 accepts a chunk larger than the default body limit", async () => {
    const owner = createUser();
    const id = await openSession(owner, { fileName: "a.bin", fileType: "application/zip", fileSize: 2 * CHUNK });
    const chunk = new Uint8Array(CHUNK + 512);
    expect((await sendChunk(owner, id, 0, chunk)).status).toBe(200);
  });
});

describe("avatar", () => {
  const avatar = (userId: string) =>
    multipart("avatar", new File([PNG], "me.png", { type: "image/png" })).then((init) =>
      upload("/api/upload-avatar", "upload-avatar", userId, init),
    );

  it("A-26 gives a changed avatar a new URL and removes the old object", async () => {
    const owner = createUser();
    const first = (await (await avatar(owner)).json()) as { image: string };
    const second = (await (await avatar(owner)).json()) as { image: string };
    expect(second.image).not.toBe(first.image);
    expect(imageOf(owner)).toBe(second.image);
    expect(await deps.storage.read(first.image.replace("/cdn/blog/", ""))).toBeNull();
    const queued = deps.db.select().from(job).where(eq(job.name, "image.variants")).all();
    expect(JSON.stringify(queued)).toContain(second.image.replace("/cdn/blog/", ""));
  });
});

describe("media library", () => {
  it("b:B10 deletes an uploaded file by the key the upload returned", async () => {
    const owner = admin();
    const init = await multipart("file", new File([PNG], "a.png", { type: "image/png" }));
    const created = await upload("/api/blog/upload", "blog/upload", owner, init);
    expect(created.status).toBe(201);
    const { key } = (await created.json()) as { key: string };
    const response = await send(`/api/blog/media/${encodeURIComponent(key)}`, {
      method: "DELETE",
      headers: { cookie: sessionCookie(owner), origin: ORIGIN },
    });
    expect(await response.json()).toEqual({ success: true });
    expect(await deps.storage.read(key)).toBeNull();
  });

  it("c:B36 filters by type before paging, with or without a stored content type", async () => {
    await deps.storage.put("f36/a.txt", new Uint8Array([1]), { contentType: "text/plain" });
    await deps.storage.put("f36/b.txt", new Uint8Array([1]), { contentType: "text/plain" });
    await deps.storage.put("f36/c.png", PNG);
    await deps.storage.put("f36/d.png", PNG, { contentType: "image/png" });
    const cookie = sessionCookie(admin());
    const page = async (query: string) => {
      const response = await send(`/api/admin/media?prefix=f36/&type=image&${query}`, { headers: { cookie } });
      expect(response.status).toBe(200);
      return (await response.json()) as { items: { key: string }[]; nextCursor?: string; truncated: boolean };
    };
    const first = await page("limit=1");
    expect(first.items.map((item) => item.key)).toEqual(["f36/c.png"]);
    const second = await page(`limit=1&cursor=${first.nextCursor}`);
    expect(second.items.map((item) => item.key)).toEqual(["f36/d.png"]);
  });

  it("c:B37 does not flag markup text inside a real image", async () => {
    const tagged = new Uint8Array([...PNG, ...new TextEncoder().encode("<object>")]);
    const init = await multipart("file", new File([tagged], "a.png", { type: "image/png" }));
    const response = await upload("/api/admin/upload", "admin/upload", admin(), init);
    expect(response.status).toBe(201);
  });
});

describe("presign routes", () => {
  it("c:B10 refuses a URL for a key the caller did not upload, and any presigned put", async () => {
    const owner = createUser();
    const { response } = await chunked(owner, "a.png", "image/png", PNG);
    const { key } = (await response.json()) as { key: string };

    const own = await post(owner, `/api/storage/presign-get?key=${key}`);
    expect(await own.json()).toEqual({ url: `/cdn/blog/${key}` });
    expect((await post(createUser(), `/api/storage/presign-get?key=${key}`)).status).toBe(403);
    expect((await post(owner, `/api/storage/presign-put?key=${key}&contentType=image/png`)).status).toBe(403);
    expect((await post(admin(), "/api/storage/presign-get?key=other.png")).status).toBe(200);
  });

  it("c:B37 checks the key and content type of presign requests", async () => {
    const owner = admin();
    expect((await post(owner, "/api/storage/presign-get?key=../etc/passwd")).status).toBe(400);
    expect((await post(owner, "/api/storage/presign-put?key=a.html&contentType=text/html")).status).toBe(400);
    expect((await post(owner, "/api/storage/presign-put?key=a.png")).status).toBe(400);
    const put = await post(owner, "/api/storage/presign-put?key=a.png&contentType=image/png");
    expect((await errorOf(put)).message).toBe(
      "Presigned uploads need the S3 storage driver. Use /api/uploads/session.",
    );
  });
});
