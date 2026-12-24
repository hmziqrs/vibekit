import { describe, expect, it } from "bun:test";

import { renderAndSanitize } from "#lib/markdown.ts";

describe("markdown sanitizer uses DOMPurify", () => {
  it("strips script tags from rendered markdown", () => {
    const result = renderAndSanitize('Hello <script>alert("xss")</script> world');
    expect(result).not.toContain("<script");
  });

  it("strips iframe tags", () => {
    const result = renderAndSanitize('Click <iframe src="evil.com"></iframe>');
    expect(result).not.toContain("<iframe");
  });

  it("strips form tags", () => {
    const result = renderAndSanitize('Fill <form action="/steal"><input></form>');
    expect(result).not.toContain("<form");
    expect(result).not.toContain("<input");
  });

  it("strips onclick handlers", () => {
    const result = renderAndSanitize("[click](javascript:alert(1))");
    expect(result).not.toContain("javascript:");
  });

  it("preserves safe HTML like links and bold", () => {
    const result = renderAndSanitize("**bold** and [link](https://example.com)");
    expect(result).toContain("<strong>bold</strong>");
    expect(result).toContain("https://example.com");
  });

  it("preserves images with valid sources", () => {
    const result = renderAndSanitize("![alt](https://example.com/image.png)");
    expect(result).toContain("<img");
    expect(result).toContain("https://example.com/image.png");
  });
});
