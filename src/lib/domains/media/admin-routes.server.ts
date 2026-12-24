import { bulkDeleteMediaSchema, storageThumbnailSchema } from "#lib/domains/media/contract.ts";
import { deleteMedia, listMedia } from "#lib/domains/media/service.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { BadRequestError } from "#lib/server/errors.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { parsePagination } from "#lib/server/http/pagination.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { generateThumbnail } from "#lib/server/thumbnail.ts";

const access = "admin";

export function mount(app: ApiApp, { storage }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/admin/media",
      name: "media.admin.list",
      security: routeSecurity("GET", { access }),
    },
    ({ url }) => {
      const query = url.searchParams;
      return listMedia(storage, {
        cursor: query.get("cursor") ?? undefined,
        limit: parsePagination({ limit: query.get("limit") }, { limit: 50 }).limit,
        prefix: query.get("prefix") ?? undefined,
        type: query.get("type") ?? undefined,
      });
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/admin/media/bulk-delete",
      name: "media.admin.bulk-delete",
      security: routeSecurity("POST", { access }),
    },
    async ({ body }) => {
      const parsed = bulkDeleteMediaSchema.safeParse(body ?? {});
      if (!parsed.success) {
        const details = parsed.error.issues.map(({ message, path }) => ({ message, path: path.join(".") }));
        throw new ApiError(400, "bad_request", "Validation failed", details);
      }
      await deleteMedia(storage, parsed.data.keys);
      return { deleted: parsed.data.keys.length };
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/admin/storage/thumbnail",
      name: "media.admin.thumbnail",
      security: routeSecurity("POST", { access }),
    },
    async ({ url }) => {
      const query = url.searchParams;
      const parsed = storageThumbnailSchema.safeParse({
        height: query.get("height") ?? undefined,
        key: query.get("key") ?? "",
        width: query.get("width") ?? undefined,
      });
      if (!parsed.success) throw new BadRequestError("Invalid parameters");
      const { key, width = 200, height = 200 } = parsed.data;
      const thumbnail = await generateThumbnail(storage, key, { height, width });
      if (!thumbnail) throw new BadRequestError("Failed to generate thumbnail");
      return Response.json(thumbnail, { status: 201 });
    },
  );
  return app;
}
