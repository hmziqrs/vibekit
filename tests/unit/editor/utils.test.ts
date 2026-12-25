import { detectEmbedProvider, getEmbedUrl } from "#lib/editor/utils/detect-embed-provider.ts";
import { describe, expect, it } from "bun:test";

describe(detectEmbedProvider, () => {
  it("detects YouTube URLs", () => {
    expect(detectEmbedProvider("https://www.youtube.com/watch?v=dQw4w9WgXcQ")?.name).toBe("youtube");
  });

  it("detects YouTube short URLs", () => {
    expect(detectEmbedProvider("https://youtu.be/dQw4w9WgXcQ")?.name).toBe("youtube");
  });

  it("detects Twitter/X URLs", () => {
    expect(detectEmbedProvider("https://twitter.com/user/status/123456789")?.name).toBe("twitter");
  });

  it("detects X.com URLs", () => {
    expect(detectEmbedProvider("https://x.com/user/status/123456789")?.name).toBe("twitter");
  });

  it("detects Vimeo URLs", () => {
    expect(detectEmbedProvider("https://vimeo.com/12345")?.name).toBe("vimeo");
  });

  it("returns null for unknown URLs", () => {
    expect(detectEmbedProvider("https://example.com")).toBeNull();
  });
});

describe(getEmbedUrl, () => {
  it("converts YouTube watch URL to embed URL", () => {
    expect(getEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
    );
  });

  it("converts YouTube short URL to embed URL", () => {
    expect(getEmbedUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("https://www.youtube.com/embed/dQw4w9WgXcQ");
  });

  it("converts Vimeo URL to player URL", () => {
    expect(getEmbedUrl("https://vimeo.com/12345")).toBe("https://player.vimeo.com/video/12345");
  });

  it("returns original URL for unknown providers", () => {
    expect(getEmbedUrl("https://example.com")).toBe("https://example.com");
  });
});
