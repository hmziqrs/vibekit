import { readEnv } from "#lib/server/env.server.ts";

const ALGORITHM = "AES-GCM";
const KEY_LENGTH = 256;
const IV_LENGTH = 12;

function getEncryptionKey(): Promise<CryptoKey> {
  const secret = readEnv(Bun.env).betterAuthSecret;
  const encoder = new TextEncoder();
  const keyMaterial = encoder.encode(secret);

  return crypto.subtle.importKey("raw", keyMaterial, { name: "HKDF" }, false, ["deriveKey"]).then((baseKey) =>
    crypto.subtle.deriveKey(
      {
        hash: "SHA-256",
        info: encoder.encode("vibekit-token-encryption"),
        name: "HKDF",
        salt: encoder.encode("oauth-token-v1"),
      },
      baseKey,
      { length: KEY_LENGTH, name: ALGORITHM },
      false,
      ["encrypt", "decrypt"],
    ),
  );
}

export async function encryptToken(plaintext: string): Promise<string> {
  const key = await getEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const encoder = new TextEncoder();

  const ciphertext = await crypto.subtle.encrypt({ iv, name: ALGORITHM }, key, encoder.encode(plaintext));
  const ivB64 = btoa(String.fromCharCode(...iv));
  const ctB64 = btoa(String.fromCharCode(...new Uint8Array(ciphertext)));
  return `${ivB64}:${ctB64}`;
}

export async function decryptToken(encrypted: string): Promise<string> {
  const [ivB64, ctB64] = encrypted.split(":");
  if (!ivB64 || !ctB64) throw new Error("Invalid encrypted token format");

  const key = await getEncryptionKey();
  const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0));
  const ciphertext = Uint8Array.from(atob(ctB64), (c) => c.charCodeAt(0));

  const decrypted = await crypto.subtle.decrypt({ iv, name: ALGORITHM }, key, ciphertext);

  return new TextDecoder().decode(decrypted);
}

export function isEncrypted(value: string): boolean {
  const parts = value.split(":");
  if (parts.length !== 2) return false;
  try {
    for (const part of parts) atob(part);
    return true;
  } catch {
    return false;
  }
}
