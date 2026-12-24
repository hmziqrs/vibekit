export type SniffedType = "audio/mpeg" | "image/gif" | "image/jpeg" | "image/png" | "image/webp" | "video/mp4";

type Bytes = number;

export const MEDIA_SIZE_LIMITS: Partial<Record<SniffedType, Bytes>> = {
  "audio/mpeg": 20 * 1024 * 1024,
  "video/mp4": 50 * 1024 * 1024,
};

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

function ascii(text: string): number[] {
  return Array.from(text, (character) => character.charCodeAt(0));
}

function isMpegAudio(bytes: Uint8Array): boolean {
  return startsWith(bytes, ascii("ID3")) || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0);
}

const MATCHERS: [SniffedType, (bytes: Uint8Array) => boolean][] = [
  ["image/png", (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ["image/jpeg", (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff])],
  ["image/gif", (bytes) => startsWith(bytes, ascii("GIF8"))],
  ["image/webp", (bytes) => startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)],
  ["video/mp4", (bytes) => startsWith(bytes, ascii("ftyp"), 4)],
  ["audio/mpeg", isMpegAudio],
];

export function sniffImageType(bytes: Uint8Array): SniffedType | null {
  const type = MATCHERS.find(([, matches]) => matches(bytes))?.[0];
  if (type === undefined) return null;
  return bytes.length > (MEDIA_SIZE_LIMITS[type] ?? Infinity) ? null : type;
}
