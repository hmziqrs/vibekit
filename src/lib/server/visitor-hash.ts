import { readEnv } from "#lib/server/env.server.ts";

export async function getVisitorHash(clientAddress: string, userAgent: string): Promise<string> {
  const secret = new TextEncoder().encode(readEnv(Bun.env).visitorHashKey);
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const data = new TextEncoder().encode(`${clientAddress}:${userAgent}`);
  return Buffer.from(await crypto.subtle.sign("HMAC", key, data)).toString("hex");
}
