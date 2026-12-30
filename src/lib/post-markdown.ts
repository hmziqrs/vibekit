import { parseDocument, type DocumentNode, type Mark } from "#lib/post-body.ts";

export interface Literal {
  prose: (value: string) => string;
  verbatim: (value: string) => string;
}

type Render = (node: DocumentNode, literal: Literal) => string;

const SPECIAL = /[\\`*_[\]<>~|]|&(?=#?\w+;)/g;
const PUNCTUATION = /[!-/:-@[-`{-~]/g;
const MASKED = /[\uE100-\uE17F]/g;
const MASK_OFFSET = 0xe100;
const UNSAFE_SCHEME = /^(?!(?:https?|mailto|tel):)[a-z][a-z\d+.-]*:/i;
const LINE_MARKER = /^([ \t]*)([#+=-])/gm;
const LINE_NUMBER = /^([ \t]*\d+)([.)])/gm;
const LISTS = new Set(["bulletList", "orderedList"]);
const INLINE = new Set(["text", "hardBreak"]);

const shifted = (value: string, offset: number): string => String.fromCharCode(value.charCodeAt(0) + offset);
const mask = (value: string): string => value.replace(PUNCTUATION, (char) => shifted(char, MASK_OFFSET));

export const unmaskText = (value: string): string => value.replace(MASKED, (char) => shifted(char, -MASK_OFFSET));
export const MARKDOWN: Literal = { prose: (value) => value.replace(SPECIAL, "\\$&"), verbatim: (value) => value };
export const MASKED_TEXT: Literal = { prose: mask, verbatim: mask };

export function paragraphText(value: string, literal: Literal): string {
  return lineStarts(literal.prose(value.trim()));
}

function lineStarts(markdown: string): string {
  return markdown.replace(LINE_MARKER, "$1\\$2").replace(LINE_NUMBER, "$1\\$2");
}

function attribute({ attrs }: { attrs?: Record<string, unknown> }, name: string): string {
  const value = attrs?.[name];
  return typeof value === "string" || typeof value === "number" ? String(value).replace(/\s+/g, " ").trim() : "";
}

const prose = (node: DocumentNode, name: string, literal: Literal): string =>
  paragraphText(attribute(node, name), literal);

const paragraphs = (...parts: string[]): string => parts.filter(Boolean).join("\n\n");

const quote = (markdown: string): string => markdown.replace(/^.*$/gm, (line) => (line ? `> ${line}` : ">"));

function address(url: string): string {
  if (UNSAFE_SCHEME.test(url)) return "";
  return url.replace(/[\s()<>]/g, (char) => `%${char.charCodeAt(0).toString(16).padStart(2, "0").toUpperCase()}`);
}

function link(url: string, label: string, literal: Literal): string {
  const href = address(url);
  return href ? `[${label || literal.prose(url)}](${literal.verbatim(href)})` : label;
}

const attributeLink = (node: DocumentNode, url: string, label: string, literal: Literal): string =>
  link(attribute(node, url), literal.prose(attribute(node, label)), literal);

function blogLink(node: DocumentNode, slugName: string, titleName: string, literal: Literal): string {
  const slug = attribute(node, slugName);
  return link(slug && `/blog/${slug}`, literal.prose(attribute(node, titleName)), literal);
}

function picture(node: DocumentNode, literal: Literal): string {
  const alt = literal.prose(attribute(node, "alt"));
  const src = address(attribute(node, "src"));
  return src ? `![${alt}](${literal.verbatim(src)})` : alt;
}

const longestTicks = (value: string): number => Math.max(0, ...(value.match(/`+/g) ?? []).map((run) => run.length));

function codeSpan(source: string, literal: Literal): string {
  const value = literal.verbatim(source.replace(/\n/g, " "));
  const fence = "`".repeat(longestTicks(value) + 1);
  const pad = value.startsWith("`") || value.endsWith("`") ? " " : "";
  return `${fence}${pad}${value}${pad}${fence}`;
}

const delimit =
  (delimiter: string) =>
  (inner: string): string =>
    inner.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_whole, before: string, body: string, after: string) =>
      body ? `${before}${delimiter}${body}${delimiter}${after}` : before + after,
    );

const MARKS: Record<string, (inner: string, mark: Mark, literal: Literal) => string> = {
  bold: delimit("**"),
  italic: delimit("*"),
  link: (inner, mark, literal) => link(attribute(mark, "href"), inner, literal),
  strike: delimit("~~"),
};

function textNode(node: DocumentNode, literal: Literal): string {
  const marks = node.marks ?? [];
  const source = node.text ?? "";
  const text = marks.some((mark) => mark.type === "code") ? codeSpan(source, literal) : literal.prose(source);
  return marks.reduce((inner, mark) => MARKS[mark.type]?.(inner, mark, literal) ?? inner, text);
}

const children = (node: DocumentNode, literal: Literal): string[] =>
  (node.content ?? []).map((child) => render(child, literal));

const inline: Render = (node, literal) => children(node, literal).join("");
const blocks: Render = (node, literal) => paragraphs(...children(node, literal));
const note: Render = (node, literal) => quote(prose(node, "text", literal));

function heading(node: DocumentNode, literal: Literal): string {
  const level = Math.min(6, Math.max(2, Number(attribute(node, "level")) || 2));
  const text = inline(node, literal).replace(/\s+/g, " ").trim();
  return text && `${"#".repeat(level)} ${text}`;
}

function codeBlock(node: DocumentNode, literal: Literal): string {
  const source = literal.verbatim((node.content ?? []).map((child) => child.text ?? "").join(""));
  const fence = "`".repeat(Math.max(3, longestTicks(source) + 1));
  const language = attribute(node, "language").replace(/[^\w+#-]/g, "");
  return `${fence}${language}\n${source}\n${fence}`;
}

const item = (marker: string, text: string): string =>
  `${marker} ${text.replace(/\n(?=.)/g, `\n${" ".repeat(marker.length + 1)}`)}`;

function listItem(node: DocumentNode, literal: Literal): string {
  return (node.content ?? []).reduce((text, child) => {
    const separator = LISTS.has(child.type) ? "\n" : "\n\n";
    return text ? `${text}${separator}${render(child, literal)}` : render(child, literal);
  }, "");
}

const bulletList: Render = (node, literal) =>
  children(node, literal)
    .map((text) => item("-", text))
    .join("\n");

function orderedList(node: DocumentNode, literal: Literal): string {
  const start = Number(attribute(node, "start")) || 1;
  return children(node, literal)
    .map((text, index) => item(`${start + index}.`, text))
    .join("\n");
}

function table(node: DocumentNode, literal: Literal): string {
  const rows = (node.content ?? []).map((row) =>
    children(row, literal).map((cell) => cell.replace(/\s*\n\s*/g, " ").replace(/(?<!\\)\|/g, "\\|")),
  );
  const width = Math.max(0, ...rows.map((cells) => cells.length));
  if (width === 0) return "";
  const line = (cells: string[]) =>
    `| ${Array.from({ length: width }, (_, index) => cells[index] ?? "").join(" | ")} |`;
  const [head = [], ...body] = rows;
  const rule = Array.from({ length: width }, () => "---");
  return [head, rule, ...body].map(line).join("\n");
}

function figure(node: DocumentNode, literal: Literal): string {
  const credit = attributeLink(node, "sourceUrl", "credit", literal);
  const caption = [literal.prose(attribute(node, "caption")), credit].filter(Boolean).join(" · ");
  return paragraphs(picture(node, literal), lineStarts(caption));
}

function timeline({ attrs }: DocumentNode, literal: Literal): string {
  const entries = Array.isArray(attrs?.["entries"]) ? (attrs["entries"] as Record<string, unknown>[]) : [];
  return entries
    .map((entry) => {
      const time = delimit("**")(literal.prose(attribute({ attrs: entry }, "time")));
      return [time, literal.prose(attribute({ attrs: entry }, "text"))].filter(Boolean).join(" ");
    })
    .filter(Boolean)
    .map((text) => item("-", text))
    .join("\n");
}

function factBox(node: DocumentNode, literal: Literal): string {
  const title = delimit("**")(literal.prose(attribute(node, "title")));
  return quote(paragraphs(title, blocks(node, literal)));
}

function sourceBlock(node: DocumentNode, literal: Literal): string {
  const named = attributeLink(node, "url", "sourceName", literal);
  return lineStarts([literal.prose(attribute(node, "label")), named].filter(Boolean).join(": "));
}

function embed(node: DocumentNode, literal: Literal): string {
  const label = attribute(node, "caption") || attribute(node, "sourceName");
  return lineStarts(link(attribute(node, "url"), literal.prose(label), literal));
}

const NODES: Record<string, Render> = {
  articleSectionEmbed: (node, literal) =>
    quote(paragraphs(prose(node, "content", literal), blogLink(node, "articleSlug", "articleTitle", literal))),
  blockquote: (node, literal) => quote(blocks(node, literal)),
  bulletList,
  codeBlock,
  correctionNote: note,
  embedBlock: embed,
  factBox,
  figureImage: figure,
  hardBreak: () => "  \n",
  heading,
  horizontalRule: () => "***",
  image: picture,
  linkPreviewCard: (node, literal) =>
    quote(paragraphs(attributeLink(node, "url", "title", literal), prose(node, "description", literal))),
  listItem,
  orderedList,
  paragraph: (node, literal) => lineStarts(inline(node, literal).trim()),
  pullQuote: (node, literal) => quote(paragraphs(prose(node, "text", literal), prose(node, "attribution", literal))),
  relatedArticle: (node, literal) =>
    quote(paragraphs(blogLink(node, "slug", "title", literal), prose(node, "excerpt", literal))),
  sourceBlock,
  table,
  text: textNode,
  timelineBlock: timeline,
  updateNote: note,
};

function render(node: DocumentNode, literal: Literal): string {
  const known = NODES[node.type];
  if (known) return known(node, literal);
  const isInline = (node.content ?? []).every((child) => INLINE.has(child.type));
  return isInline ? inline(node, literal) : blocks(node, literal);
}

export function documentMarkdown(body: string, literal: Literal = MARKDOWN): string | null {
  const document = parseDocument(body);
  return document && render(document, literal);
}
