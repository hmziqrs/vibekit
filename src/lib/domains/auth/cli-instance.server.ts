import { betterAuth } from "better-auth/minimal";
import { drizzle } from "drizzle-orm/sqlite-proxy";

import { createAuth } from "#lib/domains/auth/instance.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";

const sendNothing = () => Promise.resolve();

export const auth = betterAuth(
  createAuth({
    db: drizzle(() => Promise.resolve({ rows: [] })) as unknown as Db,
    secret: "schema-generation-only-0123456789abcdef",
    baseURL: "http://localhost:3000",
    email: {
      sendPasswordReset: sendNothing,
      sendSecurityAlert: () => Promise.resolve({ ok: true, delivered: [], queued: [] }),
      sendEmailVerification: sendNothing,
    },
  }).options,
);
