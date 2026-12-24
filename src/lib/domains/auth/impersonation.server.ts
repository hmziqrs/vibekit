import { and, eq, gt, isNull } from "drizzle-orm";

import { IMPERSONATION_SECONDS } from "#lib/domains/auth/contract.ts";
import type { createAuth } from "#lib/domains/auth/instance.server.ts";
import { transact, type Db } from "#lib/server/db/client.server.ts";
import { impersonationSession, session, user } from "#lib/server/db/tables/index.ts";
import type { Env } from "#lib/server/env.server.ts";
import { timingSafeEqual } from "#lib/server/security/timing-safe-equal.ts";
import { uuid } from "#lib/server/uuid.ts";

export const IMPERSONATOR_COOKIE = "vk_impersonator";

type Auth = ReturnType<typeof createAuth>;

export interface CookieScope {
  auth: Auth;
  env: Pick<Env, "betterAuthSecret" | "production">;
}

interface Attributes {
  path?: string;
  domain?: string;
  secure?: boolean;
}

function hmac(secret: string, value: string, encoding: "base64" | "hex"): string {
  return new Bun.CryptoHasher("sha256", secret).update(value).digest(encoding);
}

function setCookie(name: string, value: string, attributes: Attributes, maxAge: number): string {
  const { path = "/", domain, secure = false } = attributes;
  const options = { path, secure, maxAge, httpOnly: true, sameSite: "lax" as const, ...(domain ? { domain } : {}) };
  return new Bun.Cookie(name, value, options).serialize();
}

async function cookieNames({ auth }: CookieScope) {
  const { authCookies, sessionConfig } = await auth.$context;
  return { token: authCookies.sessionToken, dontRemember: authCookies.dontRememberToken, sessionConfig };
}

function signed(secret: string, value: string): string {
  return `${value}.${hmac(secret, value, "base64")}`;
}

export async function startImpersonation(
  db: Db,
  scope: CookieScope,
  input: { adminUserId: string; adminSessionToken: string; targetUserId: string; reason: string },
) {
  const { token, dontRemember } = await cookieNames(scope);
  const { betterAuthSecret: secret, production } = scope.env;
  const sessionToken = uuid();
  const id = uuid();
  const { adminUserId, adminSessionToken, targetUserId, reason } = input;
  transact(db, (tx) => {
    const expiresAt = new Date(Date.now() + IMPERSONATION_SECONDS * 1000);
    tx.insert(session).values({ id: uuid(), token: sessionToken, userId: targetUserId, expiresAt }).run();
    tx.insert(impersonationSession).values({ id, adminUserId, reason, sessionToken, targetUserId }).run();
  });
  const returnTicket = `${adminSessionToken}.${hmac(secret, adminSessionToken, "hex")}`;
  const cookies = [
    setCookie(token.name, signed(secret, sessionToken), token.attributes, IMPERSONATION_SECONDS),
    setCookie(dontRemember.name, signed(secret, "true"), dontRemember.attributes, IMPERSONATION_SECONDS),
    setCookie(IMPERSONATOR_COOKIE, returnTicket, { secure: production }, IMPERSONATION_SECONDS),
  ];
  return { id, sessionToken, cookies };
}

export function findActiveImpersonation(db: Db, sessionToken: string) {
  return db
    .select()
    .from(impersonationSession)
    .where(and(eq(impersonationSession.sessionToken, sessionToken), isNull(impersonationSession.endedAt)))
    .get();
}

export function endImpersonation(db: Db, id: string, sessionToken: string): void {
  transact(db, (tx) => {
    tx.update(impersonationSession).set({ endedAt: new Date() }).where(eq(impersonationSession.id, id)).run();
    tx.delete(session).where(eq(session.token, sessionToken)).run();
  });
}

function returningSession(db: Db, secret: string, ticket: string | null, adminUserId: string | null) {
  if (!ticket || !adminUserId) return undefined;
  const split = ticket.lastIndexOf(".");
  const token = ticket.slice(0, split);
  if (split < 1 || !timingSafeEqual(ticket.slice(split + 1), hmac(secret, token, "hex"))) return undefined;
  return db
    .select({ token: session.token, expiresAt: session.expiresAt })
    .from(session)
    .where(and(eq(session.token, token), eq(session.userId, adminUserId), gt(session.expiresAt, new Date())))
    .get();
}

export async function restoreAdminCookies(db: Db, scope: CookieScope, request: Request, adminUserId: string | null) {
  const { token, dontRemember } = await cookieNames(scope);
  const { betterAuthSecret: secret, production } = scope.env;
  const jar = new Bun.CookieMap(request.headers.get("cookie") ?? "");
  const admin = returningSession(db, secret, jar.get(IMPERSONATOR_COOKIE), adminUserId);
  const value = admin ? signed(secret, admin.token) : "";
  const maxAge = admin ? Math.floor((admin.expiresAt.getTime() - Date.now()) / 1000) : 0;
  const cookies = [
    setCookie(token.name, value, token.attributes, maxAge),
    setCookie(dontRemember.name, "", dontRemember.attributes, 0),
    setCookie(IMPERSONATOR_COOKIE, "", { secure: production }, 0),
  ];
  return { cookies, sessionCookie: admin ? `${token.name}=${encodeURIComponent(value)}` : null };
}

function hasExpired(db: Db, sessionToken: string, startedAt: Date): boolean {
  if (startedAt.getTime() + IMPERSONATION_SECONDS * 1000 <= Date.now()) return true;
  const target = db
    .select({ expiresAt: session.expiresAt, status: user.status, deletedAt: user.deletedAt })
    .from(session)
    .innerJoin(user, eq(session.userId, user.id))
    .where(eq(session.token, sessionToken))
    .get();
  if (!target || target.expiresAt <= new Date()) return true;
  return Boolean(target.deletedAt) || (target.status ?? "active") !== "active";
}

export interface Restored {
  request: Request;
  cookies: string[];
  sessionCookieName: string;
}

function withoutImpersonation(request: Request, names: string[], sessionCookie: string | null): Request {
  const kept = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part && !names.includes(part.slice(0, part.indexOf("="))));
  const headers = new Headers(request.headers);
  headers.set("cookie", [...kept, ...(sessionCookie ? [sessionCookie] : [])].join("; "));
  return new Request(request, { headers });
}

export async function endExpiredImpersonation(db: Db, scope: CookieScope, request: Request): Promise<Restored | null> {
  const header = request.headers.get("cookie");
  if (!header) return null;
  const { token, dontRemember } = await cookieNames(scope);
  const signedToken = new Bun.CookieMap(header).get(token.name);
  if (!signedToken) return null;
  const sessionToken = signedToken.slice(0, signedToken.lastIndexOf("."));
  const active = findActiveImpersonation(db, sessionToken);
  if (!active || !hasExpired(db, sessionToken, active.createdAt)) return null;
  const restore = await restoreAdminCookies(db, scope, request, active.adminUserId);
  endImpersonation(db, active.id, sessionToken);
  const names = [token.name, dontRemember.name, IMPERSONATOR_COOKIE];
  return {
    request: withoutImpersonation(request, names, restore.sessionCookie),
    cookies: restore.cookies,
    sessionCookieName: token.name,
  };
}

export function withRestoredCookies(response: Response, { cookies, sessionCookieName }: Restored): Response {
  const headers = new Headers(response.headers);
  const signedInAgain = headers.getSetCookie().some((cookie) => cookie.startsWith(`${sessionCookieName}=`));
  if (!signedInAgain) for (const cookie of cookies) headers.append("set-cookie", cookie);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
