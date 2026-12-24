const FALLBACK = "/app";

const DELETE_CODE = 0x7f;

function isUnsafe(character: string): boolean {
  return character === "\\" || character <= " " || character.charCodeAt(0) === DELETE_CODE;
}

export function safeNext(next: string | null | undefined): string {
  if (!next?.startsWith("/") || next.startsWith("//") || [...next].some(isUnsafe)) return FALLBACK;
  return next;
}
