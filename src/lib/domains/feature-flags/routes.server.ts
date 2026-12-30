import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";
import { validated } from "#lib/server/http/validated.server.ts";

import { evaluateFlagSchema, evaluateMultipleFlagsSchema, type FlagEnvironment } from "./contract.ts";
import { evaluateFeatureFlag, evaluateMultipleFlags } from "./service.server.ts";

const access = "session-or-key";

export function mount(app: ApiApp, { db, env }: Deps): ApiApp {
  const environment: FlagEnvironment = env.production ? "production" : "development";
  const contextOf = (request: Request) => ({ environment, userId: requirePrincipal(request).userId });
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/feature-flags/evaluate/:key",
      name: "feature-flags.evaluate",
      security: routeSecurity("POST", { access }),
    },
    async ({ req, params, body }) => {
      validated(evaluateFlagSchema, body);
      const key = params["key"] ?? "";
      return { enabled: await evaluateFeatureFlag(db, key, contextOf(req)), key };
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/feature-flags/evaluate",
      name: "feature-flags.evaluate-many",
      security: routeSecurity("POST", { access }),
    },
    ({ req, body }) => {
      const { keys } = validated(evaluateMultipleFlagsSchema, body);
      return evaluateMultipleFlags(db, keys, contextOf(req));
    },
  );
  return app;
}
