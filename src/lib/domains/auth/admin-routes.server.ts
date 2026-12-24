import type { z } from "zod/v4";

import { impersonateUserSchema, stopImpersonateSchema } from "#lib/domains/auth/contract.ts";
import {
  endImpersonation,
  findActiveImpersonation,
  restoreAdminCookies,
  startImpersonation,
} from "#lib/domains/auth/impersonation.server.ts";
import { findImpersonationTarget, findSessionToken } from "#lib/domains/auth/service.server.ts";
import { writeAuditLog } from "#lib/server/audit.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { BadRequestError, ForbiddenError, NotFoundError, UnauthorizedError } from "#lib/server/errors.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

function validated<Schema extends z.ZodType>(schema: Schema, body: unknown): z.infer<Schema> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

function currentSession(deps: Deps, request: Request) {
  const principal = requirePrincipal(request);
  if (principal.kind !== "session") throw new UnauthorizedError();
  const token = findSessionToken(deps.db, principal.sessionId);
  if (!token) throw new UnauthorizedError();
  return { userId: principal.userId, token };
}

async function cookieScope(deps: Deps) {
  const { authFor } = await import("#lib/server/http/auth-instance.server.ts");
  return { auth: authFor(deps), env: deps.env };
}

function withCookies(body: unknown, cookies: string[]): Response {
  const headers = new Headers();
  for (const cookie of cookies) headers.append("set-cookie", cookie);
  return Response.json(body, { headers });
}

function mountStart(app: ApiApp, deps: Deps): void {
  const security = routeSecurity("POST", { access: "admin", rateLimit: rateLimitRule("impersonate", 5, 60_000) });
  const definition = {
    method: "POST" as const,
    path: "/api/admin/users/:id/impersonate",
    name: "admin.users.impersonate",
    security,
  };
  defineRoute(app, definition, async ({ req, params, body }) => {
    const { reason } = validated(impersonateUserSchema, body);
    const admin = currentSession(deps, req);
    const target = findImpersonationTarget(deps.db, params.id ?? "");
    if (!target) throw new NotFoundError("User not found");
    if (target.id === admin.userId) throw new BadRequestError("Cannot impersonate yourself");
    if (target.role === "admin") throw new ForbiddenError("Cannot impersonate other admins");
    const started = await startImpersonation(deps.db, await cookieScope(deps), {
      adminUserId: admin.userId,
      adminSessionToken: admin.token,
      targetUserId: target.id,
      reason,
    });
    await writeAuditLog(deps.db, {
      action: "user.impersonate_start",
      entityId: started.id,
      entityType: "impersonation_session",
      metadata: {
        impersonationId: started.id,
        reason,
        targetEmail: target.email,
        targetName: target.name,
        targetUserId: target.id,
      },
      userId: admin.userId,
    });
    const targetUser = { email: target.email, id: target.id, name: target.name };
    return withCookies({ sessionToken: started.sessionToken, targetUser }, started.cookies);
  });
}

function mountStop(app: ApiApp, deps: Deps): void {
  const definition = {
    method: "POST" as const,
    path: "/api/admin/users/:id/stop-impersonate",
    name: "admin.users.stop-impersonate",
    security: routeSecurity("POST", { access: "session" }),
  };
  defineRoute(app, definition, async ({ req, body }) => {
    validated(stopImpersonateSchema, body);
    const current = currentSession(deps, req);
    const active = findActiveImpersonation(deps.db, current.token);
    if (!active) throw new NotFoundError("Active impersonation session not found");
    const { cookies } = await restoreAdminCookies(deps.db, await cookieScope(deps), req, active.adminUserId);
    endImpersonation(deps.db, active.id, current.token);
    await writeAuditLog(deps.db, {
      action: "user.impersonate_stop",
      entityId: active.id,
      entityType: "impersonation_session",
      metadata: { targetUserId: active.targetUserId },
      userId: active.adminUserId ?? current.userId,
    });
    return withCookies({ success: true }, cookies);
  });
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountStart(app, deps);
  mountStop(app, deps);
  return app;
}
