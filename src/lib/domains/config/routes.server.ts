import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { resolveConfigSchema } from "./contract.ts";
import { resolvePublicConfig } from "./service.server.ts";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/config/resolve",
      name: "config.resolve",
      security: routeSecurity("POST", { access: "public", rateLimit: rateLimitRule("config-resolve", 30) }),
    },
    ({ body }) => {
      const parsed = resolveConfigSchema.safeParse(body ?? {});
      return resolvePublicConfig(db, parsed.success ? parsed.data.keys : []);
    },
  );
  return app;
}
