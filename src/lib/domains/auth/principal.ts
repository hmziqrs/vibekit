import { and, eq, isNull } from "drizzle-orm";

import { findActiveApiKey } from "#lib/domains/api-keys/service.server.ts";
import type { createAuth } from "#lib/domains/auth/instance.server.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import { impersonationSession } from "#lib/server/db/tables/index.ts";
import type { Principal } from "#lib/server/http/principal.server.ts";

type Auth = ReturnType<typeof createAuth>;
type AuthResult = Auth["$Infer"]["Session"];

export interface ResolvedPrincipal {
  principal: Principal;
  session?: AuthResult["session"];
  user?: AuthResult["user"];
  suspended?: boolean;
}

const API_KEY_PREFIX = "Bearer vk_";

async function resolveApiKey(token: string, db: Db): Promise<ResolvedPrincipal> {
  const key = await findActiveApiKey(db, token);
  if (!key) return { principal: { kind: "anonymous", rejectedKey: true } };
  const { id, userId, role, scopes, rateLimit } = key;
  return { principal: { kind: "api-key", keyId: id, userId, role, scopes, rateLimit } };
}

function impersonatorOf(db: Db, token: string): string | null {
  const row = db
    .select({ adminUserId: impersonationSession.adminUserId })
    .from(impersonationSession)
    .where(and(eq(impersonationSession.sessionToken, token), isNull(impersonationSession.endedAt)))
    .get();
  return row?.adminUserId ?? null;
}

export async function resolvePrincipal(headers: Headers, auth: Auth, db: Db): Promise<ResolvedPrincipal> {
  const authorization = headers.get("authorization");
  if (authorization?.startsWith(API_KEY_PREFIX)) return resolveApiKey(authorization.slice("Bearer ".length), db);
  const result = await auth.api.getSession({ headers });
  if (!result) return { principal: { kind: "anonymous" } };
  const { session, user } = result;
  if (user.deletedAt || (user.status ?? "active") !== "active") {
    return { principal: { kind: "anonymous" }, suspended: user.status === "suspended" };
  }
  return {
    session,
    user,
    principal: {
      kind: "session",
      userId: user.id,
      role: user.role === "admin" ? "admin" : "user",
      sessionId: session.id,
      impersonatorId: impersonatorOf(db, session.token),
      twoFactorEnabled: user.twoFactorEnabled === true,
    },
  };
}
