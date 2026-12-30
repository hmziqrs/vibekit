export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const NAMED_ENTITIES: Record<string, string> = { amp: "&", apos: "'", gt: ">", lt: "<", nbsp: " ", quot: '"' };
const ENTITY_RE = /&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi;
const LAST_CODE_POINT = 0x10ffff;

function characterAt(codePoint: number): string {
  return codePoint > LAST_CODE_POINT ? "\ufffd" : String.fromCodePoint(codePoint);
}

export function unescapeHtml(str: string): string {
  return str.replace(ENTITY_RE, (entity, decimal?: string, hex?: string, name?: string) => {
    if (decimal) return characterAt(Number(decimal));
    if (hex) return characterAt(Number.parseInt(hex, 16));
    return NAMED_ENTITIES[name ?? ""] ?? entity;
  });
}
