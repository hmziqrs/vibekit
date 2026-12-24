const HIBP_API = "https://api.pwnedpasswords.com/range";
const MAX_BREACH_COUNT = 10;
const LOOKUP_TIMEOUT_MS = 3000;

export interface HIBPCheckResult {
  breached: boolean;
  count: number;
}

async function sha1(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const buffer = await crypto.subtle.digest("SHA-1", encoded);
  return [...new Uint8Array(buffer)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export async function checkPasswordBreach(password: string): Promise<HIBPCheckResult> {
  try {
    const hash = await sha1(password);
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);

    const response = await fetch(`${HIBP_API}/${prefix}`, {
      headers: { "User-Agent": "vibekit-security-check" },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { breached: false, count: 0 };
    }

    const body = await response.text();

    for (const line of body.split("\n")) {
      const [lineSuffix, countStr] = line.split(":");
      if (lineSuffix?.trim() === suffix) {
        const count = parseInt(countStr ?? "0", 10);
        return { breached: count > MAX_BREACH_COUNT, count };
      }
    }

    return { breached: false, count: 0 };
  } catch {
    return { breached: false, count: 0 };
  }
}
