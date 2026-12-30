import { escapeHtml, unescapeHtml } from "#lib/utils/escape-html.ts";

type Attributes = Record<string, unknown>;

export interface Mark {
  type: string;
  attrs?: Attributes;
}

export interface DocumentNode {
  type: string;
  attrs?: Attributes;
  content?: DocumentNode[];
  marks?: Mark[];
  text?: string;
}

type Render<T> = (inner: string, part: T) => string;

const TAG_RE = /<[^>]*>/g;

function attribute({ attrs }: { attrs?: Attributes }, name: string): string {
  const value = attrs?.[name];
  return typeof value === "string" || typeof value === "number" ? escapeHtml(String(value)) : "";
}

function optional(part: { attrs?: Attributes }, name: string, rename = name): string {
  const value = attribute(part, name);
  return value ? ` ${rename}="${value}"` : "";
}

const wrap = (tag: string, inner: string): string => (inner ? `<${tag}>${inner}</${tag}>` : "");
const linked = (href: string, label: string): string => (href ? `<a href="${href}">${label || href}</a>` : label);
const aligned = (part: { attrs?: Attributes }): string => optional(part, "textAlign", "align");
const spans = (cell: DocumentNode): string => optional(cell, "colspan") + optional(cell, "rowspan");

const MARKS: Record<string, Render<Mark>> = {
  bold: (inner) => `<strong>${inner}</strong>`,
  code: (inner) => `<code>${inner}</code>`,
  italic: (inner) => `<em>${inner}</em>`,
  link: (inner, mark) => `<a href="${attribute(mark, "href")}"${optional(mark, "target")}>${inner}</a>`,
  strike: (inner) => `<s>${inner}</s>`,
  underline: (inner) => `<u>${inner}</u>`,
};

const note: Render<DocumentNode> = (_inner, node) => `<aside>${wrap("p", attribute(node, "text"))}</aside>`;

function codeBlock(inner: string, node: DocumentNode): string {
  const language = attribute(node, "language");
  return `<pre><code${language ? ` class="language-${language}"` : ""}>${inner}</code></pre>`;
}

function heading(inner: string, node: DocumentNode): string {
  const level = Math.min(6, Math.max(2, Number(attribute(node, "level")) || 2));
  return `<h${level}${aligned(node)}>${inner}</h${level}>`;
}

function figure(_inner: string, node: DocumentNode): string {
  const caption = [attribute(node, "caption"), linked(attribute(node, "sourceUrl"), attribute(node, "credit"))];
  const image = `<img src="${attribute(node, "src")}" alt="${attribute(node, "alt")}">`;
  return `<figure>${image}${wrap("figcaption", caption.filter(Boolean).join(" · "))}</figure>`;
}

function timeline(_inner: string, { attrs }: DocumentNode): string {
  const entries = Array.isArray(attrs?.["entries"]) ? (attrs["entries"] as Attributes[]) : [];
  const items = entries.map(
    (entry) => `${wrap("strong", attribute({ attrs: entry }, "time"))} ${attribute({ attrs: entry }, "text")}`,
  );
  return wrap("ul", items.map((item) => wrap("li", item.trim())).join(""));
}

function relatedArticle(_inner: string, node: DocumentNode): string {
  const slug = attribute(node, "slug");
  const link = linked(slug && `/blog/${slug}`, attribute(node, "title"));
  return `<aside>${wrap("p", link)}${wrap("p", attribute(node, "excerpt"))}</aside>`;
}

function articleSection(_inner: string, node: DocumentNode): string {
  const slug = attribute(node, "articleSlug");
  const link = linked(slug && `/blog/${slug}`, attribute(node, "articleTitle"));
  return `<aside>${wrap("p", attribute(node, "content"))}${wrap("p", link)}</aside>`;
}

function source(_inner: string, node: DocumentNode): string {
  const link = linked(attribute(node, "url"), attribute(node, "sourceName"));
  return wrap("p", [attribute(node, "label"), link].filter(Boolean).join(": "));
}

function embed(_inner: string, node: DocumentNode): string {
  const label = attribute(node, "caption") || attribute(node, "sourceName");
  return wrap("p", linked(attribute(node, "url"), label));
}

function linkPreview(_inner: string, node: DocumentNode): string {
  const link = linked(attribute(node, "url"), attribute(node, "title"));
  return `<aside>${wrap("p", link)}${wrap("p", attribute(node, "description"))}</aside>`;
}

const NODES: Record<string, Render<DocumentNode>> = {
  articleSectionEmbed: articleSection,
  blockquote: (inner) => `<blockquote>${inner}</blockquote>`,
  bulletList: (inner) => `<ul>${inner}</ul>`,
  codeBlock,
  correctionNote: note,
  embedBlock: embed,
  factBox: (inner, node) => `<aside>${wrap("p", wrap("strong", attribute(node, "title")))}${inner}</aside>`,
  figureImage: figure,
  hardBreak: () => "<br>",
  heading,
  horizontalRule: () => "<hr>",
  image: (_inner, node) =>
    `<img src="${attribute(node, "src")}" alt="${attribute(node, "alt")}"${optional(node, "title")}>`,
  linkPreviewCard: linkPreview,
  listItem: (inner) => `<li>${inner}</li>`,
  orderedList: (inner, node) => `<ol${optional(node, "start")}>${inner}</ol>`,
  paragraph: (inner, node) => `<p${aligned(node)}>${inner}</p>`,
  pullQuote: (_inner, node) =>
    `<blockquote>${wrap("p", attribute(node, "text"))}${wrap("cite", attribute(node, "attribution"))}</blockquote>`,
  relatedArticle,
  sourceBlock: source,
  table: (inner) => `<table><tbody>${inner}</tbody></table>`,
  tableCell: (inner, node) => `<td${spans(node)}>${inner}</td>`,
  tableHeader: (inner, node) => `<th${spans(node)}>${inner}</th>`,
  tableRow: (inner) => `<tr>${inner}</tr>`,
  timelineBlock: timeline,
  updateNote: note,
};

function renderNode(node: DocumentNode): string {
  if (node.type === "text") {
    const text = escapeHtml(node.text ?? "");
    return (node.marks ?? []).reduce((inner, mark) => MARKS[mark.type]?.(inner, mark) ?? inner, text);
  }
  const inner = (node.content ?? []).map(renderNode).join("");
  return NODES[node.type]?.(inner, node) ?? inner;
}

export function parseDocument(body: string): DocumentNode | null {
  if (!body.trimStart().startsWith("{")) return null;
  try {
    const parsed = JSON.parse(body) as DocumentNode;
    return parsed.type === "doc" ? parsed : null;
  } catch {
    return null;
  }
}

export const isEditorDocument = (body: string): boolean => parseDocument(body) !== null;

export function documentHtml(body: string): string | null {
  const document = parseDocument(body);
  return document && renderNode(document);
}

export function bodyText(body: string | null): string {
  if (!body) return "";
  const html = documentHtml(body);
  return html === null ? body : unescapeHtml(html.replace(TAG_RE, " ")).replace(/\s+/g, " ").trim();
}
