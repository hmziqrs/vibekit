import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createImageCache } from "#lib/server/image-variants.server.ts";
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

function get(key: string, headers: Record<string, string> = {}, query = "", from = storage): Promise<Response> {
  const url = new URL(`http://localhost/cdn/blog/${key}${query}`);
  const event = { params: { key }, url, request: new Request(url, { headers }), locals: { deps: { storage: from } } };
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

describe("transformed images are cached", () => {
  let reads = 0;
  const counted = (): StorageClient => ({
    ...storage,
    async read(key) {
      const object = await storage.read(key);
      if (!object) return object;
      const source = object.body;
      const body = new ReadableStream(
        {
          async pull(controller) {
            reads++;
            controller.enqueue(await new Response(source).bytes());
            controller.close();
          },
        },
        { highWaterMark: 0 },
      );
      return { ...object, body };
    },
  });
  const fetched = async (query: string) => {
    const response = await get("uploads/cached.png", {}, query, counted());
    return { bytes: await response.bytes(), etag: response.headers.get("ETag") };
  };
  const source = (width: number) => new Bun.Image(PNG).resize(width, width).png().bytes();

  beforeAll(async () => {
    await storage.put("uploads/cached.png", await source(1000), { contentType: "image/png" });
  });

  test("resizes once for queries that ask for the same output", async () => {
    reads = 0;
    const first = await fetched("?w=640&h=320&fit=cover");
    const second = await fetched("?w=321&h=1&fit=cover&q=9");
    expect(second).toEqual(first);
    expect(reads).toBe(1);
  });

  test("encodes once for requests that arrive together", async () => {
    reads = 0;
    const [first, second] = await Promise.all([fetched("?w=960&f=avif"), fetched("?w=960&f=avif")]);
    expect(second).toEqual(first);
    expect(reads).toBe(1);
  });

  test("resizes again when the original is replaced", async () => {
    const before = await fetched("?w=320&fit=crop");
    await storage.put("uploads/cached.png", await source(200), { contentType: "image/png" });
    reads = 0;
    const after = await fetched("?w=320&fit=crop");
    expect(after.etag).not.toBe(before.etag);
    expect(reads).toBe(1);
  });
});

describe("image cache", () => {
  const rendered: string[] = [];
  const render = (name: string, size: number) => () => {
    rendered.push(name);
    return Promise.resolve({ bytes: new Uint8Array(size), contentType: "image/webp", etag: name });
  };

  test("drops the least recently used image once over its byte limit", async () => {
    rendered.length = 0;
    const cache = createImageCache(10);
    for (const name of ["a", "b", "a", "c", "a", "b"]) await cache(name, render(name, 4));
    expect(rendered).toEqual(["a", "b", "c", "b"]);
  });

  test("does not keep an image larger than the limit, or empty the cache for it", async () => {
    rendered.length = 0;
    const cache = createImageCache(10);
    for (const [name, size] of [
      ["small", 4],
      ["huge", 11],
      ["huge", 11],
      ["small", 4],
    ] as const) {
      await cache(name, render(name, size));
    }
    expect(rendered).toEqual(["small", "huge", "huge"]);
  });

  test("renders again after a failed render", async () => {
    const cache = createImageCache(10);
    await expect(cache("a", () => Promise.reject(new Error("broken image")))).rejects.toThrow("broken image");
    expect((await cache("a", render("a", 1))).etag).toBe("a");
  });
});
