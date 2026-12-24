import type { z } from "zod/v4";

import { createApiKeySchema, updateApiKeySchema } from "#lib/domains/api-keys/contract.ts";
import {
  createApiKey,
  deleteApiKey,
  getApiKeyUsage,
  listApiKeys,
  revokeApiKey,
  rotateApiKey,
  updateApiKey,
} from "#lib/domains/api-keys/service.server.ts";
import { writeAuditLog } from "#lib/server/audit.ts";
import type { Db } from "#lib/server/db/client.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { RotationPendingError } from "#lib/server/api-keys.ts";
import { ConflictError, NotFoundError } from "#lib/server/errors.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity, type RouteMethod } from "#lib/server/http/route-meta.server.ts";

const access = "session-or-key";

function validated<Schema extends z.ZodType>(schema: Schema, body: unknown): z.infer<Schema> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const details = result.error.issues.map(({ message, path }) => ({ message, path: path.map(String).join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

function security(method: RouteMethod, bucket?: string, limit?: number) {
  return routeSecurity(method, { access, rateLimit: bucket ? rateLimitRule(bucket, limit) : null });
}

function userIdOf(request: Request): string {
  return requirePrincipal(request).userId;
}

function audit(db: Db, action: string, keyId: string, userId: string) {
  return writeAuditLog(db, { action, entityId: keyId, entityType: "api_key", userId });
}

function mountReads(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    { method: "GET", path: "/api/api-keys", name: "api-keys.list", security: security("GET") },
    async ({ req }) => ({ keys: await listApiKeys(db, userIdOf(req)) }),
  );
  defineRoute(
    app,
    { method: "GET", path: "/api/api-keys/:id/usage", name: "api-keys.usage", security: security("GET") },
    async ({ req, params, query }) => {
      const keyId = params.id ?? "";
      const keys = await listApiKeys(db, userIdOf(req));
      if (!keys.some((key) => key.id === keyId)) throw new NotFoundError();
      const { limit } = parsePagination({ limit: query.limit ?? null }, { limit: 50, maxLimit: 200 });
      return { usage: await getApiKeyUsage(db, keyId, limit) };
    },
  );
}

function mountWrites(app: ApiApp, { db }: Deps): void {
  const create = security("POST", "api-key-create", 10);
  defineRoute(
    app,
    { method: "POST", path: "/api/api-keys", name: "api-keys.create", security: create },
    async ({ req, body }) => {
      const userId = userIdOf(req);
      const { expiresAt, name, rateLimit, scopes } = validated(createApiKeySchema, body);
      const options = { ...(expiresAt ? { expiresAt } : {}), ...(rateLimit ? { rateLimit } : {}) };
      const result = await createApiKey(db, userId, { name, scopes, ...options });
      await audit(db, "api_key.created", result.id, userId);
      return Response.json(result, { status: 201 });
    },
  );
  const update = security("PATCH", "api-key-mutate", 10);
  defineRoute(
    app,
    { method: "PATCH", path: "/api/api-keys/:id", name: "api-keys.update", security: update },
    async ({ req, params, body }) => {
      const userId = userIdOf(req);
      const keyId = params.id ?? "";
      const { name, rateLimit, scopes } = validated(updateApiKeySchema, body);
      await updateApiKey(db, keyId, userId, {
        ...(name === undefined ? {} : { name }),
        ...(rateLimit === undefined ? {} : { rateLimit }),
        ...(scopes === undefined ? {} : { scopes }),
      });
      await audit(db, "api_key.updated", keyId, userId);
      return { success: true };
    },
  );
}

function mountLifecycle(app: ApiApp, { db }: Deps): void {
  const rotate = security("POST", "api-key-rotate", 5);
  defineRoute(
    app,
    { method: "POST", path: "/api/api-keys/:id/rotate", name: "api-keys.rotate", security: rotate },
    async ({ req, params }) => {
      const userId = userIdOf(req);
      const keyId = params.id ?? "";
      const result = await rotateApiKey(db, keyId, userId).catch((error: unknown) => {
        if (error instanceof RotationPendingError) throw new ConflictError(error.message);
        throw error;
      });
      if (!result) throw new NotFoundError("API key not found");
      await audit(db, "api_key.rotated", keyId, userId);
      return result;
    },
  );
  const revoke = security("POST", "api-key-mutate", 10);
  defineRoute(
    app,
    { method: "POST", path: "/api/api-keys/:id/revoke", name: "api-keys.revoke", security: revoke },
    async ({ req, params }) => {
      const userId = userIdOf(req);
      const keyId = params.id ?? "";
      if (!(await revokeApiKey(db, keyId, userId))) throw new NotFoundError("API key not found");
      await audit(db, "api_key.revoked", keyId, userId);
      return { success: true };
    },
  );
  const remove = security("DELETE", "api-key-mutate", 10);
  defineRoute(
    app,
    { method: "DELETE", path: "/api/api-keys/:id", name: "api-keys.delete", security: remove },
    async ({ req, params }) => {
      const userId = userIdOf(req);
      const keyId = params.id ?? "";
      await deleteApiKey(db, keyId, userId);
      await audit(db, "api_key.deleted", keyId, userId);
      return { success: true };
    },
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountReads(app, deps);
  mountWrites(app, deps);
  mountLifecycle(app, deps);
  return app;
}
