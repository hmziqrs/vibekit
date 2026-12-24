import { afterAll, beforeEach, describe, expect, it } from "bun:test";

import { presignGet } from "#lib/domains/media/service.server.ts";
import { createS3BlobStore } from "#lib/server/storage/s3-blob.server.ts";
import { GET } from "#src/routes/cdn/blog/[...key]/+server.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";

interface Recorded {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
}

const requests: Recorded[] = [];
let reply: () => Response = () => new Response(null);

const server = Bun.serve({
  port: 0,
  async fetch(request) {
    requests.push({
      method: request.method,
      url: new URL(request.url),
      headers: request.headers,
      body: await request.text(),
    });
    return reply();
  },
});
afterAll(() => server.stop(true));

beforeEach(() => {
  requests.length = 0;
  reply = () => new Response(null);
});

const settings = {
  accessKeyId: "test-access-key",
  secretAccessKey: "test-secret-key",
  bucket: "test-bucket",
  endpoint: server.url.origin,
  region: "us-east-1",
};
const storage = createS3BlobStore(settings);

const failure = (status: number, code: string) => () =>
  new Response(`<Error><Code>${code}</Code><Message>${code}</Message></Error>`, { status });

const bytesStream = (...parts: string[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(new TextEncoder().encode(part));
      controller.close();
    },
  });

function onlyRequest(): Recorded {
  expect(requests).toHaveLength(1);
  return requests[0] as Recorded;
}

describe("S3 blob store setup", () => {
  it("offers every storage method", () => {
    for (const method of ["put", "read", "remove", "list", "getPresignedUrl", "putPresignedUrl"] as const) {
      expect(storage[method]).toBeTypeOf("function");
    }
  });

  it("returns an application URL, not a bucket URL", async () => {
    const result = await storage.put("test.txt", new Uint8Array([1, 2, 3]));

    expect(result.url).toBe("/cdn/blog/test.txt");
  });

  it("accepts an endpoint with a trailing slash", async () => {
    const slashed = createS3BlobStore({ ...settings, endpoint: `${settings.endpoint}/` });

    await slashed.put("test.txt", new Uint8Array([1]));

    expect(onlyRequest().url.pathname).toBe("/test-bucket/test.txt");
  });
});

describe("put", () => {
  it("uploads bytes with a signed PUT", async () => {
    const result = await storage.put("folder/hello.txt", new TextEncoder().encode("Hello"));

    expect(result).toMatchObject({ key: "folder/hello.txt", size: 5, contentType: "application/octet-stream" });
    const request = onlyRequest();
    expect(request.method).toBe("PUT");
    expect(request.url.pathname).toBe("/test-bucket/folder/hello.txt");
    expect(request.body).toBe("Hello");
    expect(request.headers.get("content-type")).toBe("application/octet-stream");
    expect(request.headers.get("authorization")).toContain("AWS4-HMAC-SHA256");
  });

  it("uploads a Blob body", async () => {
    const result = await storage.put("blob.txt", new Blob(["hello world"]));

    expect(result).toMatchObject({ key: "blob.txt", size: 11 });
    expect(onlyRequest().body).toBe("hello world");
  });

  it("uploads a ReadableStream body", async () => {
    const result = await storage.put("stream.txt", bytesStream("part1", "part2"));

    expect(result.size).toBe(10);
    expect(onlyRequest().body).toBe("part1part2");
  });

  it("uploads an empty stream", async () => {
    expect((await storage.put("empty.txt", bytesStream())).size).toBe(0);
  });

  it("is delivered with a long cache lifetime when the app serves it", async () => {
    await storage.put("img.png", new Uint8Array([1]), { cacheControl: "public, max-age=31536000" });
    reply = () => new Response(new Uint8Array([1]), { headers: { "content-type": "image/png", etag: '"abc"' } });
    const url = new URL("http://localhost/cdn/blog/img.png");

    const response = await GET({
      params: { key: "img.png" },
      locals: { deps: { storage } },
      request: new Request(url),
      url,
    } as unknown as Parameters<typeof GET>[0]);

    expect(response.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    await response.arrayBuffer();
  });

  it("uses the given content type", async () => {
    await storage.put("img.png", new Uint8Array([1]), { contentType: "image/png" });

    expect(onlyRequest().headers.get("content-type")).toBe("image/png");
  });

  it("throws when the bucket refuses the upload", async () => {
    reply = failure(503, "SlowDown");

    await expect(storage.put("fail.txt", new Uint8Array([1]))).rejects.toThrow("SlowDown");
  });

  it("sends the payload hash header the signature needs", async () => {
    await storage.put("test.txt", new Uint8Array([1]));

    expect(onlyRequest().headers.get("x-amz-content-sha256")).toBe("UNSIGNED-PAYLOAD");
  });

  it("refuses a key that is not a storage key", async () => {
    await expect(storage.put("../escape", new Uint8Array([1]))).rejects.toThrow("Invalid storage key");
    expect(requests).toEqual([]);
  });
});

describe("read", () => {
  const found = (type?: string) => () =>
    new Response(new Uint8Array(1024), {
      headers: { etag: '"abc"', ...(type ? { "content-type": type } : {}) },
    });

  it("returns the stored object", async () => {
    reply = found("image/png");

    const result = await storage.read("images/photo.png");

    expect(result).toMatchObject({ contentType: "image/png", size: 1024 });
    expect(result?.body).toBeInstanceOf(ReadableStream);
    expect(requests[0]?.headers.get("authorization")).toContain("AWS4-HMAC-SHA256");
  });

  it("returns null when the key does not exist", async () => {
    reply = failure(404, "NoSuchKey");

    expect(await storage.read("missing.png")).toBeNull();
  });

  it("defaults the content type when the bucket sends none", async () => {
    reply = found();

    expect((await storage.read("raw.bin"))?.contentType).toBe("application/octet-stream");
  });

  it("throws on any other failure", async () => {
    reply = failure(500, "InternalError");

    await expect(storage.read("broken.png")).rejects.toThrow();
  });
});

describe("remove", () => {
  it("sends a signed DELETE for the object", async () => {
    reply = () => new Response(null, { status: 204 });

    await storage.remove("folder/old.txt");

    const request = onlyRequest();
    expect(request.method).toBe("DELETE");
    expect(request.url.pathname).toBe("/test-bucket/folder/old.txt");
    expect(request.headers.get("authorization")).toContain("AWS4-HMAC-SHA256");
  });

  it("resolves on a 200 answer", async () => {
    expect(await storage.remove("a.txt")).toBeUndefined();
  });

  it("throws when the bucket refuses", async () => {
    reply = failure(403, "AccessDenied");

    await expect(storage.remove("a.txt")).rejects.toThrow("AccessDenied");
  });

  it("resolves on a 204 answer", async () => {
    reply = () => new Response(null, { status: 204 });

    expect(await storage.remove("b.txt")).toBeUndefined();
  });
});

describe("list", () => {
  const listing =
    (items: string, extra = "<IsTruncated>false</IsTruncated>") =>
    () =>
      new Response(
        `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Name>test-bucket</Name>${extra}${items}</ListBucketResult>`,
        { headers: { "content-type": "application/xml" } },
      );
  const entry = (key: string, details = "<Size>100</Size><LastModified>2026-01-01T00:00:00.000Z</LastModified>") =>
    `<Contents><Key>${key}</Key>${details}</Contents>`;

  it("returns the listed items", async () => {
    reply = listing(entry("a.txt") + entry("b.txt"));

    const result = await storage.list();

    expect(result.items.map((item) => item.key)).toEqual(["a.txt", "b.txt"]);
    expect(result.items[0]).toMatchObject({ size: 100, lastModified: "2026-01-01T00:00:00.000Z" });
    expect(result.truncated).toBe(false);
  });

  it("uses the version 2 listing with a signature", async () => {
    reply = listing("");

    await storage.list();

    const request = onlyRequest();
    expect(request.url.searchParams.get("list-type")).toBe("2");
    expect(request.headers.get("authorization")).toContain("AWS4-HMAC-SHA256");
  });

  it("sends the prefix and cursor", async () => {
    reply = listing("");

    await storage.list("images/", "next-page");

    expect(onlyRequest().url.searchParams.get("prefix")).toBe("images/");
    expect(requests[0]?.url.searchParams.get("continuation-token")).toBe("next-page");
  });

  it("sends the limit", async () => {
    reply = listing("");

    await storage.list(undefined, undefined, 25);

    expect(onlyRequest().url.searchParams.get("max-keys")).toBe("25");
  });

  it("returns the next cursor of a truncated listing", async () => {
    reply = listing(
      entry("a.txt"),
      "<IsTruncated>true</IsTruncated><NextContinuationToken>tok</NextContinuationToken>",
    );

    expect(await storage.list()).toMatchObject({ truncated: true, nextCursor: "tok" });
  });

  it("returns an empty listing", async () => {
    reply = listing("");

    expect(await storage.list()).toMatchObject({ items: [], truncated: false });
  });

  it("keeps truncated without a next cursor", async () => {
    reply = listing(entry("a.txt"), "<IsTruncated>true</IsTruncated>");

    const result = await storage.list();

    expect(result.truncated).toBe(true);
    expect(result.nextCursor).toBeUndefined();
  });

  it("throws when the bucket refuses", async () => {
    reply = failure(403, "AccessDenied");

    await expect(storage.list()).rejects.toThrow("AccessDenied");
  });

  it("reports a missing size as 0", async () => {
    reply = listing(entry("a.txt", "<LastModified>2026-01-01T00:00:00.000Z</LastModified>"));

    expect((await storage.list()).items[0]?.size).toBe(0);
  });

  it("leaves a missing last modified date empty", async () => {
    reply = listing(entry("a.txt", "<Size>1</Size>"));

    expect((await storage.list()).items[0]?.lastModified).toBeUndefined();
  });
});

describe("presigned URLs", () => {
  const params = async (expiresIn = 60) => new URL(await storage.getPresignedUrl("a.png", expiresIn)).searchParams;

  it("carries the AWS4 query parameters", async () => {
    const query = await params();

    for (const name of ["X-Amz-Algorithm", "X-Amz-Credential", "X-Amz-Date", "X-Amz-Expires", "X-Amz-SignedHeaders"]) {
      expect(query.get(name)).toBeTruthy();
    }
  });

  it("lasts an hour when the media service signs it", async () => {
    const url = await presignGet(createTestDb(), storage, { role: "admin", userId: "admin-1" }, "a.png");

    expect(new URL(url).searchParams.get("X-Amz-Expires")).toBe("3600");
  });

  it("uses the requested lifetime", async () => {
    expect((await params(120)).get("X-Amz-Expires")).toBe("120");
  });

  it("names the access key in the credential", async () => {
    expect((await params()).get("X-Amz-Credential")).toStartWith("test-access-key/");
  });

  it("names the region in the credential", async () => {
    expect((await params()).get("X-Amz-Credential")).toContain("/us-east-1/s3/aws4_request");
  });

  it("has a hex signature", async () => {
    expect((await params()).get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("points at the configured endpoint and bucket", async () => {
    const url = new URL(await storage.getPresignedUrl("a.png", 60));

    expect(url.origin).toBe(settings.endpoint);
    expect(url.pathname).toBe("/test-bucket/a.png");
  });

  it("signs uploads for the same object", async () => {
    const url = new URL(await storage.putPresignedUrl("a.png", "image/png", 60));

    expect(url.pathname).toBe("/test-bucket/a.png");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
  });

  it("handles keys with every allowed special character", async () => {
    await storage.put("a-b_c.d/e.f-1.txt", new Uint8Array([1]));

    expect(onlyRequest().url.pathname).toBe("/test-bucket/a-b_c.d/e.f-1.txt");
  });
});
