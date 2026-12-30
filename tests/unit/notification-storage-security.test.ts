import { deleteMany } from "#lib/domains/notifications/service.server.ts";
import { notification, user } from "#lib/server/db/tables/index.ts";
import { createNotification } from "#lib/domains/notifications/notify.server.ts";
import { requireBlobKey } from "#lib/server/storage/blob-key.ts";
import { createTestDb } from "#root/tests/helpers/test-db.ts";
import { describe, expect, it } from "bun:test";

const db = createTestDb();
db.insert(user).values({ id: "user-1", name: "U", email: "u@example.test" }).run();

describe("Notification preference schema", () => {
  it("accepts push channel", async () => {
    const { notificationPreferenceSchema } = await import("#lib/domains/notifications/contract.ts");
    const result = notificationPreferenceSchema.safeParse({
      channel: "push",
      enabled: true,
      type: "broadcast",
    });
    expect(result.success).toBe(true);
  });

  it("accepts email channel", async () => {
    const { notificationPreferenceSchema } = await import("#lib/domains/notifications/contract.ts");
    const result = notificationPreferenceSchema.safeParse({
      channel: "email",
      enabled: false,
      type: "comment",
    });
    expect(result.success).toBe(true);
  });

  it("accepts in_app channel", async () => {
    const { notificationPreferenceSchema } = await import("#lib/domains/notifications/contract.ts");
    const result = notificationPreferenceSchema.safeParse({
      channel: "in_app",
      enabled: true,
      type: "mention",
    });
    expect(result.success).toBe(true);
  });

  it("rejects unknown channel", async () => {
    const { notificationPreferenceSchema } = await import("#lib/domains/notifications/contract.ts");
    const result = notificationPreferenceSchema.safeParse({
      channel: "sms",
      enabled: true,
      type: "alert",
    });
    expect(result.success).toBe(false);
  });
});

describe("Notification link sanitization", () => {
  async function stored(link: string | undefined): Promise<string | null | undefined> {
    db.delete(notification).run();
    await createNotification(db, {
      title: "T",
      type: "info",
      userId: "user-1",
      ...(link === undefined ? {} : { link }),
    });
    return db.select().from(notification).get()?.link;
  }

  it("allows relative paths", async () => {
    expect(await stored("/app/blog/post-1")).toBe("/app/blog/post-1");
    expect(await stored("/settings")).toBe("/settings");
  });

  it("blocks absolute URLs", async () => {
    expect(await stored("https://evil.example")).toBeNull();
    expect(await stored("http://example.com")).toBeNull();
  });

  it("blocks protocol-relative URLs", async () => {
    expect(await stored("//evil.example/steal")).toBeNull();
  });

  it("blocks javascript: URLs", async () => {
    expect(await stored("javascript:alert(1)")).toBeNull();
  });

  it("stores null for a missing or empty link", async () => {
    expect(await stored(undefined)).toBeNull();
    expect(await stored("")).toBeNull();
  });
});

describe("Storage key validation", () => {
  it("allows normal keys", () => {
    expect(requireBlobKey("uploads/avatar.png")).toBe("uploads/avatar.png");
    expect(requireBlobKey("blog/images/photo.jpg")).toBe("blog/images/photo.jpg");
  });

  it("blocks path traversal", () => {
    expect(() => requireBlobKey("../etc/passwd")).toThrow();
    expect(() => requireBlobKey("uploads/../../secret")).toThrow();
  });

  it("blocks absolute paths", () => {
    expect(() => requireBlobKey("/etc/passwd")).toThrow();
  });

  it("blocks null bytes", () => {
    expect(() => requireBlobKey("file.png\0.jpg")).toThrow();
  });
});

describe("Bulk delete limit", () => {
  const ids = (count: number) => Array.from({ length: count }, (_, i) => `id-${i}`);

  it("limits one call to 100 ids", () => {
    expect(deleteMany(db, "user-1", ids(200))).toBe(100);
  });

  it("keeps all ids when under the limit", () => {
    expect(deleteMany(db, "user-1", ids(50))).toBe(50);
  });
});

describe("Magic bytes validation for chunked upload", () => {
  it("validates JPEG magic bytes", async () => {
    const { matchesMagicBytes } = await import("#lib/domains/media/upload-rules.server.ts");
    const jpegHeader = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(matchesMagicBytes(jpegHeader, "image/jpeg")).toBe(true);
  });

  it("rejects non-JPEG data for JPEG content type", async () => {
    const { matchesMagicBytes } = await import("#lib/domains/media/upload-rules.server.ts");
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    expect(matchesMagicBytes(pngHeader, "image/jpeg")).toBe(false);
  });

  it("passes unknown MIME types (no signature defined)", async () => {
    const { matchesMagicBytes } = await import("#lib/domains/media/upload-rules.server.ts");
    const arbitrary = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
    expect(matchesMagicBytes(arbitrary, "application/x-custom")).toBe(true);
  });

  it("validates PNG magic bytes", async () => {
    const { matchesMagicBytes } = await import("#lib/domains/media/upload-rules.server.ts");
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(matchesMagicBytes(pngHeader, "image/png")).toBe(true);
  });
});

describe("Chunked upload virus scanning", () => {
  it("blocks assembled chunk with PE executable header", async () => {
    const { scanBuffer } = await import("#lib/domains/media/virus-scan.server.ts");
    const { matchesMagicBytes } = await import("#lib/domains/media/upload-rules.server.ts");

    const assembled = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);

    expect(matchesMagicBytes(assembled, "application/octet-stream")).toBe(true);

    const scanResult = await scanBuffer(assembled);
    expect(scanResult.clean).toBe(false);
    expect(scanResult.threats).toContain("PE-Executable");
  });

  it("blocks assembled chunk with ELF executable header", async () => {
    const { scanBuffer } = await import("#lib/domains/media/virus-scan.server.ts");
    const assembled = new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01]);
    const result = await scanBuffer(assembled);
    expect(result.clean).toBe(false);
    expect(result.threats).toContain("ELF-Executable");
  });

  it("blocks assembled chunk with EICAR test signature", async () => {
    const { scanBuffer } = await import("#lib/domains/media/virus-scan.server.ts");
    const assembled = new Uint8Array([0x58, 0x35, 0x4f, 0x21, 0x50, 0x25, 0x40, 0x41, 0x50, 0x5b]);
    const result = await scanBuffer(assembled);
    expect(result.clean).toBe(false);
    expect(result.threats).toContain("EICAR-Test");
  });

  it("passes assembled chunk with valid JPEG data", async () => {
    const { scanBuffer } = await import("#lib/domains/media/virus-scan.server.ts");
    const assembled = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const result = await scanBuffer(assembled);
    expect(result.clean).toBe(true);
    expect(result.threats).toEqual([]);
  });

  it("detects embedded PE header within first 1KB of large assembled chunk", async () => {
    const { scanBuffer } = await import("#lib/domains/media/virus-scan.server.ts");
    const assembled = new Uint8Array(2048);
    assembled[200] = 0x50;
    assembled[201] = 0x45;
    assembled[202] = 0x00;
    assembled[203] = 0x00;
    const result = await scanBuffer(assembled);
    expect(result.clean).toBe(false);
    expect(result.threats).toContain("Embedded-PE");
  });
});
