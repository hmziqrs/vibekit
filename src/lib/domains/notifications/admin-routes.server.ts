import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { broadcastNotificationSchema } from "./contract.ts";
import { broadcast } from "./service.server.ts";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  const security = routeSecurity("POST", { access: "admin", rateLimit: rateLimitRule("broadcast", 5, 60_000) });
  defineRoute(
    app,
    { method: "POST", path: "/api/admin/notifications/broadcast", name: "notifications.admin.broadcast", security },
    async ({ req, body }) => {
      const parsed = broadcastNotificationSchema.safeParse(body ?? {});
      if (!parsed.success) {
        const details = parsed.error.issues.map((issue) => ({ message: issue.message, path: issue.path.join(".") }));
        throw new ApiError(400, "bad_request", "Validation failed", details);
      }
      const count = await broadcast(db, requirePrincipal(req).userId, parsed.data);
      return Response.json({ count, success: true }, { status: 201 });
    },
  );
  return app;
}
