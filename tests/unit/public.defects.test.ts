import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { StorageClient } from "#lib/server/services/types.ts";
import { createFsBlobStore } from "#lib/server/storage/fs-blob.server.ts";
import { GET } from "#src/routes/cdn/blog/[...key]/+server.ts";

const TEXT = "0123456789";
const PNG = Uint8Array.fromBase64(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
);

let directory: string;
let storage: StorageClient;

beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), "vibekit-cdn-"));
  storage = createFsBlobStore(directory);
  await storage.put("uploads/note.txt", new TextEncoder().encode(TEXT), { contentType: "text/plain" });
  await storage.put("uploads/page.svg", new TextEncoder().encode("<svg/>"), { contentType: "image/svg+xml" });
  await storage.put("uploads/dot.png", PNG, { contentType: "image/png" });
  await mkdir(join(directory, "uploads", "folder"), { recursive: true });
});

afterAll(async () => {
  await rm(directory, { recursive: true, force: true });
});

function get(key: string, headers: Record<string, string> = {}, query = ""): Promise<Response> {
  const url = new URL(`http://localhost/cdn/blog/${key}${query}`);
  const event = { params: { key }, url, request: new Request(url, { headers }), locals: { deps: { storage } } };
  return Promise.resolve(GET(event as unknown as Parameters<typeof GET>[0]));
}

describe("c:B48 blob delivery", () => {
  test("c:B48 does not serve metadata sidecars", async () => {
    expect((await get("uploads/note.txt.meta.json")).status).toBe(404);
  });

  test("c:B48 answers 404 for a directory", async () => {
    expect((await get("uploads/folder")).status).toBe(404);
  });

  test("c:B48 answers 404 for a key that leaves the store", async () => {
    expect((await get("../outside")).status).toBe(404);
  });

  test("c:B48 serves stored bytes with validators and nosniff", async () => {
    const response = await get("uploads/note.txt");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(TEXT);
    expect(response.headers.get("ETag")).toBeTruthy();
    expect(response.headers.get("Accept-Ranges")).toBe("bytes");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
  });

  test("c:B48 answers 304 when the ETag matches", async () => {
    const etag = (await get("uploads/note.txt")).headers.get("ETag") ?? "";
    const response = await get("uploads/note.txt", { "if-none-match": etag });
    expect(response.status).toBe(304);
    expect(await response.text()).toBe("");
  });

  test.each([
    ["bytes=2-4", "234", "bytes 2-4/10"],
    ["bytes=7-", "789", "bytes 7-9/10"],
    ["bytes=-3", "789", "bytes 7-9/10"],
  ])("c:B48 serves the range %s", async (range, body, contentRange) => {
    const response = await get("uploads/note.txt", { range });
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Range")).toBe(contentRange);
    expect(await response.text()).toBe(body);
  });

  test("c:B48 answers 416 for a range past the end", async () => {
    const response = await get("uploads/note.txt", { range: "bytes=20-30" });
    expect(response.status).toBe(416);
    expect(response.headers.get("Content-Range")).toBe("bytes */10");
  });

  test("c:B48 forces a download for types that can run script", async () => {
    expect((await get("uploads/page.svg")).headers.get("Content-Disposition")).toBe("attachment");
    expect((await get("uploads/dot.png")).headers.get("Content-Disposition")).toBeNull();
  });

  test("c:B48 transforms an image when the query asks for it", async () => {
    const response = await get("uploads/dot.png", {}, "?w=320");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400, stale-while-revalidate=3600");
  });
});

describe("image resizing is bounded", () => {
  async function output(query: string): Promise<{ width: number; height: number; etag: string | null }> {
    const response = await get("uploads/wide.png", {}, query);
    const { width, height } = await new Bun.Image(await response.bytes()).metadata();
    return { width, height, etag: response.headers.get("ETag") };
  }

  beforeAll(async () => {
    const wide = await new Bun.Image(PNG).resize(2400, 1200).png().bytes();
    await storage.put("uploads/wide.png", wide, { contentType: "image/png" });
    await storage.put("variants/uploads/wide.png/640.webp", PNG, { contentType: "image/webp" });
  });

  test("answers every size between two steps with the same image", async () => {
    const first = await output("?w=321&h=1&fit=cover&q=1");
    const second = await output("?w=640&h=320&fit=cover&q=99");
    expect(first).toEqual(second);
    expect(first).toMatchObject({ width: 640, height: 320 });
  });

  test("caps a requested size at the largest step", async () => {
    expect(await output("?w=4096&fit=contain")).toMatchObject({ width: 1920, height: 960 });
  });

  test.each(["?w=640", "?w=321", "?w=500&q=3&cache=bust", "?w=640&f=png&h=tall"])(
    "serves the stored variant for %s",
    async (query) => {
      const response = await get("uploads/wide.png", {}, query);
      expect(await response.bytes()).toEqual(PNG);
      expect(response.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    },
  );
});
