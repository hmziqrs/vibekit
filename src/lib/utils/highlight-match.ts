import { escapeHtml } from "#lib/utils/escape-html.ts";

const MARK = '<mark class="bg-brand/20 text-foreground rounded-chip px-1">';

export function highlightMatch(text: string, term: string): string {
  if (!term) return escapeHtml(text);
  const pattern = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)})`, "gi");
  return text
    .split(pattern)
    .map((part, index) => (index % 2 === 1 ? `${MARK}${escapeHtml(part)}</mark>` : escapeHtml(part)))
    .join("");
}
