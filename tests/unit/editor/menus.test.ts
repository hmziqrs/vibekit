import { filterPastedTags } from "#lib/editor/utils/clean-paste.ts";
import { describe, expect, it } from "bun:test";

describe(filterPastedTags, () => {
  it("allows basic formatting tags", () => {
    const input = "<p>Hello <strong>world</strong></p>";
    expect(filterPastedTags(input)).toBe(input);
  });

  it("strips script tags but preserves text content", () => {
    const input = '<p>Hello</p><script>alert("xss")</script>';
    expect(filterPastedTags(input)).toBe('<p>Hello</p>alert("xss")');
  });

  it("strips style tags but preserves text content", () => {
    const input = "<p>Hello</p><style>body{color:red}</style>";
    expect(filterPastedTags(input)).toBe("<p>Hello</p>body{color:red}");
  });

  it("preserves link href and target", () => {
    const input = '<a href="https://example.com" target="_blank">link</a>';
    expect(filterPastedTags(input)).toBe(input);
  });

  it("strips link onclick", () => {
    const input = '<a href="https://example.com" onclick="evil()">link</a>';
    expect(filterPastedTags(input)).toBe('<a href="https://example.com">link</a>');
  });

  it("strips img onerror", () => {
    const input = '<img onerror="alert(1)">';
    expect(filterPastedTags(input)).toBe("<img>");
  });

  it("preserves table colspan/rowspan", () => {
    const input = '<td colspan="2" rowspan="3">cell</td>';
    expect(filterPastedTags(input)).toBe(input);
  });

  it("strips unknown tags completely", () => {
    const input = "<div><marquee>text</marquee></div>";
    expect(filterPastedTags(input)).toBe("<div>text</div>");
  });

  it("preserves headings, lists, blockquotes", () => {
    const input = "<h2>Title</h2><ul><li>item</li></ul><blockquote>quote</blockquote>";
    expect(filterPastedTags(input)).toBe(input);
  });

  it("handles empty input", () => {
    expect(filterPastedTags("")).toBe("");
  });

  it("preserves allowed img attrs", () => {
    const input = '<img src="photo.jpg">';
    expect(filterPastedTags(input)).toBe(input);
  });
});
