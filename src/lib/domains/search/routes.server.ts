import { publicSearch } from "#lib/domains/search/service.server.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { rateLimitRule, routeSecurity } from "#lib/server/http/route-meta.server.ts";

const CACHE = { "Cache-Control": "public, max-age=60, stale-while-revalidate=30" };

export function mount(app: ApiApp, { search }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/search",
      name: "search.public",
      security: routeSecurity("GET", { access: "public", rateLimit: rateLimitRule("search", 30) }),
    },
    async ({ url }) => Response.json(await publicSearch(search, url.searchParams), { headers: CACHE }),
  );
  return app;
}
