export function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";

  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return trimmed;
}

export function isValidUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;

  try {
    if (/^\w+:\/\//i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
      return false;
    }
    const parsed = new URL(normalizeUrl(trimmed));
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
