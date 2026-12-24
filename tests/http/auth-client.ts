import { deps, handleRequest, ORIGIN } from "#root/tests/http/gateway-harness.ts";
import { and, eq } from "drizzle-orm";

import * as tables from "#lib/server/db/tables/index.ts";

export const PASSWORD = "correct-horse-battery-staple";

let addresses = 0;

export function uniqueEmail(prefix = "person"): string {
  return `${prefix}-${Bun.randomUUIDv7()}@example.com`;
}

export class Browser {
  readonly jar = new Map<string, string>();
  readonly peer: string;

  constructor(peer = `198.51.100.${(addresses += 1) % 250}`) {
    this.peer = peer;
  }

  absorb(response: Response): void {
    for (const header of response.headers.getSetCookie()) {
      const cookie = new Bun.Cookie(header);
      if (cookie.maxAge === 0 || cookie.value === "") this.jar.delete(cookie.name);
      else this.jar.set(cookie.name, header.slice(header.indexOf("=") + 1).split(";")[0] ?? "");
    }
  }

  async request(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}): Promise<Response> {
    const text = typeof body === "string" ? body : body === undefined ? undefined : JSON.stringify(body);
    const cookie = [...this.jar].map(([name, value]) => `${name}=${value}`).join("; ");
    const request = new Request(`${ORIGIN}${path}`, {
      method,
      ...(text === undefined ? {} : { body: text }),
      headers: {
        origin: ORIGIN,
        "user-agent": "vibekit-test",
        ...(cookie ? { cookie } : {}),
        ...(text === undefined
          ? {}
          : { "content-type": "application/json", "content-length": String(Buffer.byteLength(text)) }),
        ...headers,
      },
    });
    const response = await handleRequest(request, { peer: this.peer });
    this.absorb(response);
    return response;
  }

  post(path: string, body: unknown = {}): Promise<Response> {
    return this.request(path, "POST", body);
  }

  signIn(email: string, password = PASSWORD): Promise<Response> {
    return this.post("/api/auth/sign-in/email", { email, password });
  }

  async sessionUser() {
    const response = await this.request("/api/auth/get-session");
    const body = (await response.json()) as { user: Record<string, unknown> } | null;
    return body?.user ?? null;
  }
}

export function mailsTo(to: string): { subject: string; text: string }[] {
  return deps.db
    .select()
    .from(tables.job)
    .where(eq(tables.job.name, "email.send"))
    .all()
    .map((row) => row.payload as { to: string; subject: string; text: string })
    .filter((mail) => mail.to === to);
}

export function alertsTo(to: string, kind: string): number {
  return mailsTo(to).filter((mail) => mail.subject === `Security alert: ${kind}`).length;
}

export function eventsOf(userId: string, eventType: string) {
  return deps.db
    .select()
    .from(tables.securityEvent)
    .where(and(eq(tables.securityEvent.userId, userId), eq(tables.securityEvent.eventType, eventType)))
    .all();
}

export function userByEmail(email: string) {
  const row = deps.db.select().from(tables.user).where(eq(tables.user.email, email)).get();
  if (!row) throw new Error("No such user");
  return row;
}

export function sessionsOf(userId: string) {
  return deps.db.select().from(tables.session).where(eq(tables.session.userId, userId)).all();
}

export async function register(browser = new Browser(), email = uniqueEmail()) {
  const signUp = await browser.post("/api/auth/sign-up/email", { name: "Test Person", email, password: PASSWORD });
  if (signUp.status !== 200) throw new Error(`Sign-up answered ${signUp.status}: ${await signUp.text()}`);
  const link = mailsTo(email)
    .map((mail) => /https?:\/\/\S*verify-email\?\S+/.exec(mail.text)?.[0])
    .find(Boolean);
  if (!link) throw new Error("No verification link was mailed");
  const { pathname, search } = new URL(link);
  await browser.request(`${pathname}${search}`);
  return { browser, email, id: userByEmail(email).id };
}

export async function signedIn(fields: Partial<typeof tables.user.$inferInsert> = {}) {
  const account = await register();
  const response = await account.browser.signIn(account.email);
  if (response.status !== 200) throw new Error(`Sign-in answered ${response.status}`);
  if (Object.keys(fields).length > 0) {
    deps.db.update(tables.user).set(fields).where(eq(tables.user.id, account.id)).run();
  }
  return account;
}

function base32Bytes(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...value.replaceAll("=", "")].map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], (byte) => Number.parseInt(byte, 2));
}

export function totp(uri: string): string {
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(Math.floor(Date.now() / 30_000)));
  const digest = new Bun.CryptoHasher("sha1", base32Bytes(secret)).update(counter).digest();
  const offset = (digest.at(-1) ?? 0) & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

export async function enrol(browser: Browser) {
  const enabled = await browser.post("/api/auth/two-factor/enable", { password: PASSWORD });
  const { totpURI, backupCodes } = (await enabled.json()) as { totpURI: string; backupCodes: string[] };
  const verified = await browser.post("/api/auth/two-factor/verify-totp", { code: totp(totpURI) });
  if (verified.status !== 200) throw new Error(`Enrolment answered ${verified.status}`);
  return { totpURI, backupCodes };
}
