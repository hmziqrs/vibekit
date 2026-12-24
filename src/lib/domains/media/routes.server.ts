import {
  listUploadSessionsSchema,
  storagePresignGetSchema,
  storagePresignPutSchema,
} from "#lib/domains/media/contract.ts";
import { deleteMedia, listMedia, presignGet, presignPut } from "#lib/domains/media/service.server.ts";
import { ownedSession } from "#lib/domains/media/uploads.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { BadRequestError } from "#lib/server/errors.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { parseTransformQuery, transformUrl, variantSrcset } from "#lib/server/image-variants.server.ts";
import {
  cleanupChunks,
  deleteUploadSession,
  getUploadProgress,
  listUploadSessions,
} from "#lib/server/upload-session.ts";

const access = "session-or-key";
const IMAGE_CACHE = { "Cache-Control": "public, max-age=86400, stale-while-revalidate=3600" };

function mountImages(app: ApiApp): void {
  const security = routeSecurity("GET", { access: "public" });
  defineRoute(app, { method: "GET", path: "/api/image/:key", name: "media.image", security }, ({ params, url }) =>
    Response.json(
      { url: transformUrl(params["key"] ?? "", parseTransformQuery(url.searchParams)) },
      { headers: IMAGE_CACHE },
    ),
  );
  defineRoute(
    app,
    { method: "GET", path: "/api/image/:key/srcset", name: "media.image.srcset", security },
    ({ params, url }) =>
      Response.json(
        { srcset: variantSrcset(params["key"] ?? "", parseTransformQuery(url.searchParams).format) },
        { headers: IMAGE_CACHE },
      ),
  );
}

function mountUploadSessions(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/uploads/session/:id",
      name: "media.upload-session.get",
      security: routeSecurity("GET", { access }),
    },
    async ({ req, params }) => {
      const session = await ownedSession(db, requirePrincipal(req).userId, params["id"] ?? "");
      return { ...session, progress: getUploadProgress(session) };
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: "/api/uploads/session/:id",
      name: "media.upload-session.delete",
      security: routeSecurity("DELETE", { access, rateLimit: rateLimitRule("upload-delete", 10) }),
    },
    async ({ req, params }) => {
      const sessionId = params["id"] ?? "";
      await ownedSession(db, requirePrincipal(req).userId, sessionId);
      await deleteUploadSession(db, sessionId);
      await cleanupChunks(sessionId);
      return { deleted: true };
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/uploads/sessions",
      name: "media.upload-session.list",
      security: routeSecurity("GET", { access }),
    },
    async ({ req, url }) => {
      const parsed = listUploadSessionsSchema.safeParse(Object.fromEntries(url.searchParams));
      const options = parsed.data?.status ? { status: parsed.data.status } : undefined;
      return { sessions: await listUploadSessions(db, requirePrincipal(req).userId, options) };
    },
  );
}

function mountPresign(app: ApiApp, { db, storage }: Deps): void {
  const security = routeSecurity("POST", { access, rateLimit: rateLimitRule("presign", 20) });
  defineRoute(
    app,
    { method: "POST", path: "/api/storage/presign-get", name: "media.presign-get", security },
    async ({ req, url }) => {
      const parsed = storagePresignGetSchema.safeParse({ key: url.searchParams.get("key") ?? "" });
      if (!parsed.success) throw new BadRequestError("Invalid key parameter");
      return { url: await presignGet(db, storage, requirePrincipal(req), parsed.data.key) };
    },
  );
  defineRoute(
    app,
    { method: "POST", path: "/api/storage/presign-put", name: "media.presign-put", security },
    async ({ req, url }) => {
      const parsed = storagePresignPutSchema.safeParse({
        contentType: url.searchParams.get("contentType") ?? undefined,
        key: url.searchParams.get("key") ?? "",
      });
      if (!parsed.success) throw new BadRequestError("Invalid parameters");
      const { key, contentType } = parsed.data;
      return { url: await presignPut(storage, requirePrincipal(req), { key, contentType }) };
    },
  );
}

function mountBlogMedia(app: ApiApp, { storage }: Deps): void {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/blog/media",
      name: "media.blog.list",
      security: routeSecurity("GET", { access: "admin" }),
    },
    ({ url }) => {
      const query = url.searchParams;
      return listMedia(storage, {
        cursor: query.get("cursor") ?? undefined,
        limit: parsePagination({ limit: query.get("limit") }, { limit: 50 }).limit,
        prefix: query.get("prefix") ?? undefined,
      });
    },
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: "/api/blog/media/:key",
      name: "media.blog.delete",
      security: routeSecurity("DELETE", { access: "admin", rateLimit: rateLimitRule("blog-mutate") }),
    },
    async ({ params }) => {
      await deleteMedia(storage, [params["key"] ?? ""]);
      return { success: true };
    },
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountImages(app);
  mountUploadSessions(app, deps);
  mountPresign(app, deps);
  mountBlogMedia(app, deps);
  return app;
}
