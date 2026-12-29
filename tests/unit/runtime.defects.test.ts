import { Database } from "bun:sqlite";
import { afterAll, describe, expect, it } from "bun:test";

import { auditLog, job, user } from "#lib/server/db/tables/index.ts";
import { createEmailService } from "#lib/server/email/index.ts";
import { createQueuedEmailClient } from "#lib/server/email/queued-client.server.ts";
import { readEnv } from "#lib/server/env.server.ts";
import {
  transformImage,
  transformUrl,
  variantSrcset,
  variantUrl,
  writeVariants,
} from "#lib/server/image-variants.server.ts";
import { runCleanup } from "#lib/domains/system/cleanup.server.ts";
import { createFsBlobStore, PresignUnsupportedError } from "#lib/server/storage/fs-blob.server.ts";
import { generateThumbnail } from "#lib/domains/media/thumbnail.server.ts";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const temporary = temporaryDatabase();
afterAll(temporary.remove);
const storage = createFsBlobStore(temporary.directory.path("uploads"));

const PIXEL = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWmuVQAAAABJRU5ErkJggg=="),
  (character) => character.charCodeAt(0),
);
const photo = await new Bun.Image(PIXEL).resize(800, 400).png().bytes();

async function sizeOf(bytes: Uint8Array) {
  const { width, height } = await new Bun.Image(bytes).metadata();
  return [width, height];
}

async function blobBytes(key: string) {
  const object = await storage.read(key);
  if (!object) throw new Error(`missing ${key}`);
  return new Uint8Array(await new Response(object.body).arrayBuffer());
}

describe("Stripe and settings", () => {
  it.each(["c:B05", "b:B08"])("%s reads STRIPE_SECRET_KEY from the validated environment", () => {
    const env = readEnv({ BETTER_AUTH_SECRET: "x", STRIPE_SECRET_KEY: "sk_test_value" });
    expect(env.STRIPE_SECRET_KEY).toBe("sk_test_value");
  });
});

describe("mail", () => {
  it("A-43 queues every mail instead of sending or dropping it", async () => {
    const service = createEmailService(createQueuedEmailClient(temporary.db), "https://vibekit.link");
    await service.sendWelcome("a@example.test", "A");
    await service.sendPasswordReset("b@example.test", "https://vibekit.link/r");
    const rows = temporary.db.select().from(job).all();
    expect(rows.map((row) => [row.name, row.status])).toEqual([
      ["email.send", "queued"],
      ["email.send", "queued"],
    ]);
  });
});

describe("images", () => {
  it("A-09 builds local URLs without a hosted image service", () => {
    expect(variantUrl("a.jpg", 800)).toBe("/cdn/blog/a.jpg?w=960");
    expect(variantSrcset("a.jpg")).not.toContain(["cdn", "cgi"].join("-"));
    expect(transformUrl("a.jpg", { quality: 70, width: 200, fit: "cover" })).toBe(
      "/cdn/blog/a.jpg?w=200&fit=cover&q=70",
    );
  });

  it("A-09 writes resized WebP variants without enlarging", async () => {
    await storage.put("photo.png", photo, { contentType: "image/png" });
    await writeVariants(storage, "photo.png");
    expect(await sizeOf(await blobBytes("variants/photo.png/320.webp"))).toEqual([320, 160]);
    expect(await sizeOf(await blobBytes("variants/photo.png/1920.webp"))).toEqual([800, 400]);
  });

  it.each([
    ["contain", [1000, 500]],
    ["scale-down", [800, 400]],
    ["cover", [1000, 1000]],
    ["crop", [400, 400]],
  ] as const)("A-09 transforms with fit %s", async (fit, expected) => {
    const result = await transformImage(photo, { width: 1000, height: 1000, fit });
    expect(result.contentType).toBe("image/webp");
    expect(await sizeOf(result.bytes)).toEqual([...expected]);
  });

  it("A-09 derives the missing side from the source aspect", async () => {
    expect(await sizeOf((await transformImage(photo, { height: 100 })).bytes)).toEqual([200, 100]);
  });

  it("c:B38 stores a resized WebP thumbnail", async () => {
    const result = await generateThumbnail(storage, "photo.png", { width: 100, height: 100 });
    expect(result?.key).toBe("thumbs/photo_100x100.webp");
    expect(await sizeOf(await blobBytes("thumbs/photo_100x100.webp"))).toEqual([100, 100]);
  });
});

describe("filesystem storage", () => {
  it.each(["../escape.txt", "/etc/passwd", "a/../../b", "a\\b", "a b"])("c:B06 refuses the key %s", async (key) => {
    await expect(storage.put(key, new Uint8Array([1]))).rejects.toThrow("Invalid storage key");
    await expect(storage.remove(key)).rejects.toThrow("Invalid storage key");
    expect(await storage.read(key)).toBeNull();
  });

  it("c:B06 hides sidecars and directories", async () => {
    await storage.put("dir/file.png", PIXEL, { contentType: "image/png" });
    expect(await storage.read("dir/file.png.meta.json")).toBeNull();
    expect(await storage.read("dir")).toBeNull();
  });

  it("c:B11 refuses a presigned upload and serves reads from /cdn/blog", async () => {
    await expect(storage.putPresignedUrl("a.png", "image/png", 3600)).rejects.toBeInstanceOf(PresignUnsupportedError);
    expect(await storage.getPresignedUrl("a.png", 3600)).toBe("/cdn/blog/a.png");
  });

  it("b:B35 pages through every key by cursor", async () => {
    const paged = createFsBlobStore(temporary.directory.path("paged"));
    for (const key of ["b.txt", "a/2.txt", "a/1.txt", "a-3.txt", "c.txt"]) {
      await paged.put(key, new Uint8Array([1]), { contentType: "text/plain" });
    }
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await paged.list(undefined, cursor, 2);
      seen.push(...page.items.map((entry) => entry.key));
      cursor = page.nextCursor;
      expect(page.truncated).toBe(cursor !== undefined);
    } while (cursor);
    expect(seen).toEqual(["a-3.txt", "a/1.txt", "a/2.txt", "b.txt", "c.txt"]);
    expect((await paged.list("a/")).items.map((entry) => entry.key)).toEqual(["a/1.txt", "a/2.txt"]);
  });
});

describe("cleanup", () => {
  const banned = {
    id: "banned",
    name: "B",
    email: "banned@example.test",
    status: "suspended",
    banExpiresAt: new Date(0),
  } as const;

  it("c:B01 audits a system unban with a null actor", async () => {
    temporary.db.insert(user).values(banned).run();
    expect((await runCleanup(temporary.db)).expiredBans).toBe(1);
    expect(temporary.db.select().from(auditLog).all()).toMatchObject([{ action: "user.unban", userId: null }]);
  });

  it("b:B06 rolls a cleanup step back when part of it fails", async () => {
    const sqlite = new Database(temporary.path);
    temporary.db
      .insert(user)
      .values({ ...banned, id: "again", email: "again@example.test" })
      .run();
    sqlite.run("CREATE TRIGGER refuse_audit BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT, 'refused'); END");
    await expect(runCleanup(temporary.db)).rejects.toThrow("refused");
    const [row] = sqlite.query("SELECT status FROM user WHERE id = 'again'").all();
    expect(row).toEqual({ status: "suspended" });
    sqlite.run("DROP TRIGGER refuse_audit");
    sqlite.close();
  });
});
