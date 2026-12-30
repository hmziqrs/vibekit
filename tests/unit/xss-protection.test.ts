import { highlightMatch } from "#lib/utils/highlight-match.ts";
import { describe, expect, it } from "bun:test";

describe("XSS protection in search highlight", () => {
  it("escapes HTML tags in search text", () => {
    const result = highlightMatch("<script>alert(1)</script>", "script");
    expect(result).not.toContain("<script>");
    expect(result).toContain("&lt;");
    expect(result).toContain("&gt;");
    expect(result).toContain("<mark");
  });

  it("escapes HTML tags in text even when query is present", () => {
    const result = highlightMatch("hello <img> world", "hello");
    expect(result).not.toContain("<img>");
    expect(result).toContain("&lt;img&gt;");
    expect(result).toContain("<mark");
  });

  it("escapes both text and query when both contain HTML", () => {
    const result = highlightMatch("bold text", "<b>");
    expect(result).not.toContain("<b>");
  });

  it("does not inject unescaped HTML from text", () => {
    const malicious = "<img src=x onerror=alert(1)>";
    const result = highlightMatch(malicious, "x");
    expect(result).not.toContain("<img");
    expect(result).not.toContain("<script");
    expect(result).toContain("&lt;img");
    expect(result).toContain("&gt;");
  });

  it("returns escaped text when no term provided", () => {
    const result = highlightMatch("<script>alert(1)</script>", "");
    expect(result).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("preserves normal text highlighting", () => {
    const result = highlightMatch("hello world", "world");
    expect(result).toBe('hello <mark class="bg-brand/20 text-foreground rounded-chip px-1">world</mark>');
  });

  it("escapes ampersands in text", () => {
    const result = highlightMatch("foo & bar", "&");
    expect(result).toContain("&amp;");
    expect(result).toContain("<mark");
  });

  it("matches the text itself, not the letters of an escape", () => {
    expect(highlightMatch("Tom & Jerry", "amp")).toBe("Tom &amp; Jerry");
    expect(highlightMatch("a < b", "lt")).toBe("a &lt; b");
  });

  it("marks every match in any letter case and reads the term literally", () => {
    expect(highlightMatch("C++ and c++", "c++").match(/<mark/g)).toHaveLength(2);
  });

  it("escapes double quotes in text", () => {
    const result = highlightMatch('say "hello"', '"hello"');
    expect(result).toContain("&quot;");
  });
});
