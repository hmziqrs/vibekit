const MAX_KEY_LENGTH = 200;
const SEGMENT = /^[A-Za-z0-9._-]+$/;

export class InvalidBlobKeyError extends Error {
  constructor() {
    super("Invalid storage key");
    this.name = "InvalidBlobKeyError";
  }
}

export function parseBlobKey(key: string): string | null {
  if (key.length > MAX_KEY_LENGTH || key.includes("..")) return null;
  return key.split("/").every((segment) => segment !== "." && SEGMENT.test(segment)) ? key : null;
}

export function requireBlobKey(key: string): string {
  const parsed = parseBlobKey(key);
  if (parsed === null) throw new InvalidBlobKeyError();
  return parsed;
}
