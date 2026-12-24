import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { eq } from "drizzle-orm";

import { job, newsletterSubscriber } from "#lib/server/db/tables/index.ts";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
}

export function mailTo(address: string): Mail[] {
  const rows = deps.db.select().from(job).where(eq(job.name, "email.send")).all();
  return rows.map((row) => row.payload as unknown as Mail).filter((mail) => mail.to === address);
}

let peers = 0;
export const nextPeer = () => `198.51.100.${(peers += 1)}`;

export function signedIn(role: "user" | "admin" = "user") {
  const id = createUser(role === "admin" ? { role, twoFactorEnabled: true } : {});
  return { id, cookie: sessionCookie(id) };
}

export function call(method: string, path: string, options: { cookie?: string; body?: unknown } = {}) {
  const text = options.body === undefined ? undefined : JSON.stringify(options.body);
  return send(
    path,
    {
      method,
      ...(text === undefined ? {} : { body: text }),
      headers: {
        origin: ORIGIN,
        ...(options.cookie ? { cookie: options.cookie } : {}),
        ...(text === undefined
          ? {}
          : { "content-type": "application/json", "content-length": String(Buffer.byteLength(text)) }),
      },
    },
    { peer: nextPeer() },
  );
}

export const subscriberOf = (email: string) =>
  deps.db.select().from(newsletterSubscriber).where(eq(newsletterSubscriber.email, email)).get();

export async function subscribe(email: string) {
  const response = await call("POST", "/api/newsletter/subscribe", { body: { email } });
  const row = subscriberOf(email);
  if (!row) throw new Error(`No subscriber after ${response.status}`);
  return { response, row };
}
