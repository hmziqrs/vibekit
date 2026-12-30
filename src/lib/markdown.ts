import { sanitizeHtml } from "#lib/sanitize-html.ts";
import { documentHtml } from "#lib/post-body.ts";
import { escapeHtml, unescapeHtml } from "#lib/utils/escape-html.ts";
import hljs from "highlight.js";
import { micromark } from "micromark";
import { gfm, gfmHtml } from "micromark-extension-gfm";

const CODE_BLOCK_RE = /<pre><code(?:\s+class="language-(\w+)")?>([\s\S]*?)<\/code><\/pre>/g;

function highlightCodeBlocks(html: string): string {
  return html.replace(CODE_BLOCK_RE, (_match, lang: string | undefined, code: string) => {
    const rawCode = unescapeHtml(code).trim();
    const highlighted =
      lang && hljs.getLanguage(lang)
        ? hljs.highlight(rawCode, { language: lang }).value
        : hljs.highlightAuto(rawCode).value;

    const langAttr = lang ? ` class="language-${lang} hljs"` : ' class="hljs"';
    return `<pre><code${langAttr}>${highlighted}</code></pre>`;
  });
}

function renderMarkdown(raw: string): string {
  if (!raw) {
    return "";
  }

  return micromark(raw, {
    extensions: [gfm()],
    htmlExtensions: [gfmHtml()],
  });
}

function finish(html: string): string {
  const highlighted = highlightCodeBlocks(html);
  return sanitizeHtml(highlighted.replaceAll("<img ", '<img loading="lazy" decoding="async" '));
}

export const renderAndSanitize = (raw: string): string => finish(renderMarkdown(raw));

export const renderPost = (body: string): string => finish(documentHtml(body) ?? renderMarkdown(body));

export { escapeHtml, highlightCodeBlocks };
