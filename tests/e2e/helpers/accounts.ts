import { readFile } from "node:fs/promises";

import type { APIRequestContext } from "#root/tests/e2e/html-capture.ts";
import { forwardedAddress } from "./address";
import { totp } from "./totp";

export const PORT = process.env["E2E_PORT"] ?? "4173";
export const ORIGIN = `http://127.0.0.1:${PORT}`;
export const DATABASE_FILE = "e2e-data/e2e.db";
export const SECRET_FILE = "e2e-data/admin-totp.json";
export const ADMIN = { email: "admin@vibekit.local", name: "Test Admin", password: "Admin12345678" };
export const USER = { email: "user@vibekit.local", name: "Test User", password: "User12345678" };

export type Credentials = { email: string; password: string };

export async function adminSecret(): Promise<string> {
  const { secret } = JSON.parse(await readFile(SECRET_FILE, "utf8")) as { secret: string };
  return secret;
}

export async function createVerifiedUser(request: APIRequestContext): Promise<Credentials> {
  const user = { email: `fresh-${crypto.randomUUID()}@vibekit.local`, password: "Fresh-User-12345678" };
  const headers = { origin: ORIGIN, "x-forwarded-for": forwardedAddress() };
  const created = await request.post("/api/auth/sign-up/email", { data: { ...user, name: "Fresh User" }, headers });
  if (!created.ok()) throw new Error(`sign-up answered ${created.status()}: ${await created.text()}`);
  const { Database } = await import("bun:sqlite");
  const database = new Database(DATABASE_FILE);
  try {
    database.run("PRAGMA busy_timeout = 5000");
    database.run("UPDATE user SET email_verified = 1 WHERE email = ?", [user.email]);
  } finally {
    database.close();
  }
  return user;
}

export async function signInByApi(request: APIRequestContext, { email, password }: Credentials): Promise<void> {
  const headers = { origin: ORIGIN, "x-forwarded-for": forwardedAddress() };
  const response = await request.post("/api/auth/sign-in/email", { data: { email, password }, headers });
  if (!response.ok()) throw new Error(`sign-in of ${email} answered ${response.status()}: ${await response.text()}`);
  const body = (await response.json()) as { twoFactorRedirect?: boolean };
  if (!body.twoFactorRedirect) return;
  const verified = await request.post("/api/auth/two-factor/verify-totp", {
    data: { code: totp(await adminSecret()) },
    headers,
  });
  if (!verified.ok()) throw new Error(`two-factor of ${email} answered ${verified.status()}: ${await verified.text()}`);
}
