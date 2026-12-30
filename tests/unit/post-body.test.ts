import { renderPost } from "#lib/markdown.ts";
import { bodyText, isEditorDocument } from "#lib/post-body.ts";
import { describe, expect, it } from "bun:test";

interface Part {
  type: string;
  attrs?: Record<string, unknown>;
  content?: Part[];
  marks?: Part[];
  text?: string;
}

const saved = (...content: Part[]): string => JSON.stringify({ type: "doc", content });
const text = (value: string, ...marks: Part[]): Part => ({ type: "text", text: value, marks });
const block = (type: string, attrs: Record<string, unknown>, ...content: Part[]): Part => ({ type, attrs, content });

describe("renderPost", () => {
  it("renders Markdown bodies as before", () => {
    expect(renderPost("## Title\n\n**bold**")).toBe("<h2>Title</h2>\n<p><strong>bold</strong></p>");
  });

  it("renders the document the editor saves", () => {
    const body = saved(
      block("heading", { level: 2 }, text("Title")),
      block("paragraph", { textAlign: "center" }, text("a & b", { type: "bold" }), { type: "hardBreak" }),
      block("bulletList", {}, block("listItem", {}, block("paragraph", {}, text("one")))),
    );
    expect(renderPost(body)).toBe(
      '<h2>Title</h2><p align="center"><strong>a &amp; b</strong><br></p><ul><li><p>one</p></li></ul>',
    );
  });

  it("highlights code and loads images lazily", () => {
    const html = renderPost(
      saved(
        block("codeBlock", { language: "ts" }, text("const a = 1 < 2;")),
        block("figureImage", { alt: "Alt", caption: "Caption", credit: "Ann", src: "/cdn/blog/a.png" }),
      ),
    );
    expect(html).toContain('class="language-ts hljs"');
    expect(html).toContain("hljs-keyword");
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("<figcaption>Caption · Ann</figcaption>");
  });

  it.each<[string, Record<string, unknown>, string]>([
    ["correctionNote", { text: "Fixed a date" }, "Fixed a date"],
    ["updateNote", { text: "New price" }, "New price"],
    ["pullQuote", { attribution: "Ann", text: "Quote" }, "<cite>Ann</cite>"],
    ["relatedArticle", { slug: "other", title: "Other" }, 'href="/blog/other"'],
    ["articleSectionEmbed", { articleSlug: "other", articleTitle: "Other", content: "Part" }, "Part"],
    ["linkPreviewCard", { title: "Site", url: "https://example.test/" }, 'href="https://example.test/"'],
    ["embedBlock", { caption: "Talk", url: "https://example.test/v" }, ">Talk</a>"],
    ["sourceBlock", { label: "Source", sourceName: "Paper", url: "https://example.test/p" }, "Source: <a"],
    ["timelineBlock", { entries: [{ text: "Launch", time: "2026" }] }, "<strong>2026</strong> Launch"],
    ["factBox", { title: "Key Facts" }, "<strong>Key Facts</strong>"],
  ])("shows what a %s holds", (type, attrs, expected) => {
    expect(renderPost(saved(block(type, attrs)))).toContain(expected);
  });

  it("keeps the text of a node it does not know", () => {
    expect(renderPost(saved(block("future", {}, block("paragraph", {}, text("kept")))))).toBe("<p>kept</p>");
  });

  it("lets no script through text, attributes or links", () => {
    const html = renderPost(
      saved(
        block("paragraph", {}, text("<img src=x onerror=alert(1)>")),
        block("paragraph", {}, text("link", { type: "link", attrs: { href: "javascript:alert(1)" } })),
        block("image", { alt: '" onerror="alert(1)', src: "/a.png" }),
      ),
    );
    expect(html).not.toContain("javascript:");
    expect(html).toEndWith('src="/a.png" alt="&quot; onerror=&quot;alert(1)">');
    expect(html).toContain("&lt;img src=x");
  });
});

describe("bodyText", () => {
  it("reads the words of a document, not its JSON", () => {
    const body = saved(block("paragraph", {}, text("Tom & Jerry")), block("updateNote", { text: "later" }));
    expect(bodyText(body)).toBe("Tom & Jerry later");
    expect(bodyText("plain **words**")).toBe("plain **words**");
    expect(bodyText(null)).toBe("");
  });

  it("treats other JSON as text", () => {
    expect(isEditorDocument('{"a":1}')).toBe(false);
    expect(isEditorDocument("{ broken")).toBe(false);
  });
});
