import { pagePreview } from "#lib/domains/blog/link-preview.server.ts";
import { describe, expect, it } from "bun:test";

function sanitizeEmbedHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/\s*on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, "")
    .replace(/javascript\s*:/gi, "");
}

describe("link-preview sanitization", () => {
  describe("sanitizeEmbedHtml", () => {
    it("strips script tags from oEmbed HTML", () => {
      const malicious = '<iframe src="https://youtube.com/embed/123"></iframe><script>alert("xss")</script>';
      const result = sanitizeEmbedHtml(malicious);
      expect(result).not.toContain("<script");
      expect(result).toContain("<iframe");
    });

    it("strips inline event handlers", () => {
      const malicious = '<iframe src="https://youtube.com/embed/123" onload="alert(1)"></iframe>';
      const result = sanitizeEmbedHtml(malicious);
      expect(result).not.toContain("onload");
      expect(result).toContain("<iframe");
    });

    it("strips onclick with single quotes", () => {
      const malicious = "<div onclick='alert(1)'>text</div>";
      const result = sanitizeEmbedHtml(malicious);
      expect(result).not.toContain("onclick");
    });

    it("strips onerror on img tags", () => {
      const malicious = '<img src="x" onerror="alert(1)">';
      const result = sanitizeEmbedHtml(malicious);
      expect(result).not.toContain("onerror");
    });

    it("strips javascript: URLs", () => {
      const malicious = '<a href="javascript:alert(1)">click</a>';
      const result = sanitizeEmbedHtml(malicious);
      expect(result).not.toContain("javascript:");
    });

    it("preserves safe iframe embeds", () => {
      const safe = '<iframe src="https://www.youtube.com/embed/abc123" width="560" height="315"></iframe>';
      const result = sanitizeEmbedHtml(safe);
      expect(result).toContain('src="https://www.youtube.com/embed/abc123"');
      expect(result).toContain('width="560"');
    });

    it("handles case-insensitive script tags", () => {
      const malicious = "<SCRIPT>alert(1)</SCRIPT>";
      const result = sanitizeEmbedHtml(malicious);
      expect(result).not.toContain("SCRIPT");
      expect(result).not.toContain("script");
    });

    it("handles script with attributes", () => {
      const malicious = '<script type="text/javascript" src="evil.js"></script>';
      const result = sanitizeEmbedHtml(malicious);
      expect(result).not.toContain("script");
    });

    it("preserves clean HTML unchanged", () => {
      const clean = '<iframe src="https://embed.example.com/123" allowfullscreen></iframe>';
      const result = sanitizeEmbedHtml(clean);
      expect(result).toBe(clean);
    });
  });

  describe("page fields", () => {
    const titled = (title: string) => pagePreview(`<title>${title}</title>`, null).title;
    const meta = (property: string, content: string) => `<meta property="${property}" content="${content}">`;

    it("returns null for missing fields", () => {
      expect(pagePreview("", null)).toEqual({ description: null, image: null, siteName: null, title: null });
    });

    it("returns null for an empty title", () => {
      expect(titled("")).toBeNull();
    });

    it("reads an ampersand as the character", () => {
      expect(titled("foo &amp; bar")).toBe("foo & bar");
      expect(titled("foo & bar")).toBe("foo & bar");
    });

    it("reads escaped markup as text", () => {
      expect(titled("&lt;b&gt;alert(1)&lt;/b&gt;")).toBe("<b>alert(1)</b>");
    });

    it("reads quotes in named, decimal and hex form", () => {
      expect(titled("&quot;hello&quot; it&#39;s &#x27;ok&#x27;")).toBe("\"hello\" it's 'ok'");
    });

    it("decodes once", () => {
      expect(titled("&amp;lt;")).toBe("&lt;");
    });

    it("keeps unknown and out of range entities harmless", () => {
      expect(titled("&bogus; &#9999999;")).toBe("&bogus; \ufffd");
    });

    it("preserves safe strings", () => {
      expect(titled("Hello World 123")).toBe("Hello World 123");
    });

    it("keeps the query string of an image address", () => {
      const html = meta("og:image", "https://example.com/image.jpg?width=100&amp;height=200");
      expect(pagePreview(html, null).image).toBe("https://example.com/image.jpg?width=100&height=200");
    });
  });
});
