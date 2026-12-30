import { describe, expect, it } from "bun:test";

describe("storage Key Generation", () => {
  it("generates unique keys", async () => {
    const { generateStorageKey } = await import("#lib/domains/media/upload-rules.server.ts");
    const key1 = generateStorageKey("photo.jpg");
    const key2 = generateStorageKey("photo.jpg");
    expect(key1).not.toBe(key2);
  });

  it("preserves extension", async () => {
    const { generateStorageKey } = await import("#lib/domains/media/upload-rules.server.ts");
    const key = generateStorageKey("photo.png");
    expect(key.endsWith(".png")).toBe(true);
  });

  it("lowercases extension", async () => {
    const { generateStorageKey } = await import("#lib/domains/media/upload-rules.server.ts");
    const key = generateStorageKey("photo.JPEG");
    expect(key.endsWith(".jpeg")).toBe(true);
  });

  it("uses filename as extension when no dot", async () => {
    const { generateStorageKey } = await import("#lib/domains/media/upload-rules.server.ts");
    const key = generateStorageKey("noextension");
    expect(key.endsWith(".noextension")).toBe(true);
  });
});

describe("upload Validation", () => {
  it("validates image types", async () => {
    const { validateImageUpload } = await import("#lib/domains/media/upload-rules.server.ts");
    const validFile = { size: 1024, type: "image/jpeg" } as File;
    expect(validateImageUpload(validFile)).toBeNull();

    const invalidFile = { size: 1024, type: "application/pdf" } as File;
    expect(validateImageUpload(invalidFile)).toContain("Invalid file type");
  });

  it("validates image size", async () => {
    const { validateImageUpload } = await import("#lib/domains/media/upload-rules.server.ts");
    const largeFile = { size: 10 * 1024 * 1024, type: "image/jpeg" } as File;
    expect(validateImageUpload(largeFile)).toContain("too large");
  });

  it("validates media types", async () => {
    const { validateMediaUpload } = await import("#lib/domains/media/upload-rules.server.ts");
    const videoFile = { size: 10 * 1024 * 1024, type: "video/mp4" } as File;
    expect(validateMediaUpload(videoFile)).toBeNull();

    const invalidFile = { size: 1024, type: "application/exe" } as File;
    expect(validateMediaUpload(invalidFile)).toContain("Invalid file type");
  });

  it("validates media size limits by type", async () => {
    const { validateMediaUpload } = await import("#lib/domains/media/upload-rules.server.ts");
    const largeVideo = { size: 100 * 1024 * 1024, type: "video/mp4" } as File;
    expect(validateMediaUpload(largeVideo)).toContain("too large");

    const largeAudio = { size: 50 * 1024 * 1024, type: "audio/mpeg" } as File;
    expect(validateMediaUpload(largeAudio)).toContain("too large");
  });
});
