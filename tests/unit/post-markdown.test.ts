import { pageText } from "@hmziqrs/brand-core/twins";
import { describe, expect, it } from "bun:test";

import { documentMarkdown, MASKED_TEXT, unmaskText } from "#lib/post-markdown.ts";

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
const paragraph = (...content: Part[]): Part => block("paragraph", {}, ...content);
const item = (...content: Part[]): Part => block("listItem", {}, ...content);
const mark = (type: string, attrs: Record<string, unknown> = {}): Part => ({ type, attrs });
const written = (...content: Part[]): string | null => documentMarkdown(saved(...content));

const plain = (...content: Part[]): string =>
  unmaskText(
    pageText({
      site: { name: "Site" },
      entry: {
        slug: "post",
        kind: "blog",
        title: "",
        path: "/blog/post",
        locales: ["en"],
        body: documentMarkdown(saved(...content), MASKED_TEXT) ?? "",
      },
    }),
  );

describe("documentMarkdown", () => {
  it("leaves a body that is not an editor document alone", () => {
    expect(documentMarkdown("## Title")).toBeNull();
    expect(documentMarkdown('{"a":1}')).toBeNull();
    expect(documentMarkdown("{ broken")).toBeNull();
    expect(written()).toBe("");
  });

  it("writes headings, paragraphs, rules and hard breaks", () => {
    expect(
      written(
        block("heading", { level: 1 }, text("Title")),
        block("heading", { level: 3 }, text("Part")),
        paragraph(text("one"), { type: "hardBreak" }, text("two")),
        block("horizontalRule", {}),
      ),
    ).toBe("## Title\n\n### Part\n\none  \ntwo\n\n***");
  });

  it("writes marks, keeping the spaces outside them", () => {
    expect(
      written(
        paragraph(
          text("bold ", mark("bold")),
          text("italic", mark("italic")),
          text(" "),
          text("gone", mark("strike")),
          text(" "),
          text("under", mark("underline")),
          text(" "),
          text("a `tick` *here*", mark("code")),
          text(" "),
          text("here", mark("link", { href: "https://example.test/a (b)" }), mark("bold")),
        ),
      ),
    ).toBe("**bold** *italic* ~~gone~~ under ``a `tick` *here*`` **[here](https://example.test/a%20%28b%29)**");
  });

  it("escapes what Markdown would read as markup", () => {
    expect(
      written(
        paragraph(text("# not a heading")),
        paragraph(text("- not a list")),
        paragraph(text("2026. A year")),
        paragraph(text("a*b_c[d]<e>`f\\g|h~i &copy; & j")),
      ),
    ).toBe(
      "\\# not a heading\n\n\\- not a list\n\n2026\\. A year\n\na\\*b\\_c\\[d\\]\\<e\\>\\`f\\\\g\\|h\\~i \\&copy; & j",
    );
  });

  it("drops the address of a link that could run script", () => {
    expect(
      written(
        paragraph(text("click", mark("link", { href: "javascript:alert(1)" }))),
        block("image", { alt: "Alt", src: "data:text/html,x" }),
        block("embedBlock", { caption: "Talk", url: " JAVASCRIPT:alert(1)" }),
      ),
    ).toBe("click\n\nAlt\n\nTalk");
  });

  it("writes nested and numbered lists", () => {
    expect(
      written(
        block(
          "bulletList",
          {},
          item(paragraph(text("one")), block("bulletList", {}, item(paragraph(text("inner"))))),
          item(paragraph(text("two")), paragraph(text("more"))),
        ),
        block("orderedList", { start: 3 }, item(paragraph(text("three"))), item(paragraph(text("four")))),
      ),
    ).toBe("- one\n  - inner\n- two\n\n  more\n\n3. three\n4. four");
  });

  it("writes quotes, code and tables", () => {
    const cell = (value: string, type = "tableCell"): Part => block(type, {}, paragraph(text(value)));
    expect(
      written(
        block("blockquote", {}, paragraph(text("first")), paragraph(text("second"))),
        block("codeBlock", { language: "md" }, text("```\n# *raw*\n```")),
        block(
          "table",
          {},
          block("tableRow", {}, cell("Name", "tableHeader"), cell("Use", "tableHeader")),
          block("tableRow", {}, cell("a|b")),
        ),
      ),
    ).toBe("> first\n>\n> second\n\n````md\n```\n# *raw*\n```\n````\n\n| Name | Use |\n| --- | --- |\n| a\\|b |  |");
  });

  it.each<[string, Record<string, unknown>, string]>([
    ["correctionNote", { text: "Fixed a date" }, "> Fixed a date"],
    ["updateNote", { text: "New price" }, "> New price"],
    ["pullQuote", { attribution: "Ann", text: "Quote" }, "> Quote\n>\n> Ann"],
    ["relatedArticle", { slug: "other", title: "Other", excerpt: "Short" }, "> [Other](/blog/other)\n>\n> Short"],
    [
      "articleSectionEmbed",
      { articleSlug: "other", articleTitle: "Other", content: "Part" },
      "> Part\n>\n> [Other](/blog/other)",
    ],
    [
      "linkPreviewCard",
      { title: "Site", url: "https://example.test/", description: "About" },
      "> [Site](https://example.test/)\n>\n> About",
    ],
    ["embedBlock", { url: "https://example.test/v" }, "[https://example.test/v](https://example.test/v)"],
    [
      "sourceBlock",
      { label: "Source", sourceName: "Paper", url: "https://example.test/p" },
      "Source: [Paper](https://example.test/p)",
    ],
    ["timelineBlock", { entries: [{ text: "Launch", time: "2026" }, { text: "Later" }] }, "- **2026** Launch\n- Later"],
    ["factBox", { title: "Key Facts" }, "> **Key Facts**"],
    ["image", { alt: "Alt", src: "/cdn/blog/a.png" }, "![Alt](/cdn/blog/a.png)"],
    [
      "figureImage",
      { alt: "Alt", caption: "Caption", credit: "Ann", sourceUrl: "https://example.test/", src: "/a.png" },
      "![Alt](/a.png)\n\nCaption · [Ann](https://example.test/)",
    ],
  ])("writes what a %s holds", (type, attrs, expected) => {
    expect(written(block(type, attrs))).toBe(expected);
  });

  it("keeps the text of a node it does not know", () => {
    expect(written(block("future", {}, paragraph(text("kept")), paragraph(text("too"))))).toBe("kept\n\ntoo");
  });

  it("gives plain text its punctuation back", () => {
    expect(
      plain(
        paragraph(text("2 * 3 * 4 is snake_case_name "), text("#1", mark("bold"))),
        paragraph(text("docs", mark("link", { href: "https://example.test/_a_" }))),
        block("codeBlock", {}, text("```\n**x**\n```")),
      ),
    ).toBe("2 * 3 * 4 is snake_case_name #1\n\ndocs (https://example.test/_a_)\n\n```\n**x**\n```\n\nMore from Site\n");
  });
});
