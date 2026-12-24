import type { z } from "zod/v4";

import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { evaluateFlagSchema, evaluateMultipleFlagsSchema, type FlagEnvironment } from "./contract.ts";
import { evaluateFeatureFlag, evaluateMultipleFlags } from "./service.server.ts";

const access = "session-or-key";

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body ?? {});
  if (parsed.success) return parsed.data;
  const details = parsed.error.issues.map((issue) => ({ message: issue.message, path: issue.path.join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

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
      parse(evaluateFlagSchema, body);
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
      const { keys } = parse(evaluateMultipleFlagsSchema, body);
      return evaluateMultipleFlags(db, keys, contextOf(req));
    },
  );
  return app;
}
