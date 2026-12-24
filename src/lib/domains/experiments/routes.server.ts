import type { z } from "zod/v4";

import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { assignVariantSchema, recordEventSchema } from "./contract.ts";
import { assignUser, getExperimentResults, recordUserEvent } from "./service.server.ts";

const access = "session-or-key";

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body ?? {});
  if (parsed.success) return parsed.data;
  const details = parsed.error.issues.map((issue) => ({ message: issue.message, path: issue.path.join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

const keyOf = (params: Record<string, string>) => params["key"] ?? "";

export function mount(app: ApiApp, { db }: Deps): ApiApp {
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/experiments/:key/assign",
      name: "experiments.assign",
      security: routeSecurity("POST", { access }),
    },
    ({ req, params, body }) => {
      const { sessionId } = parse(assignVariantSchema, body);
      return assignUser(db, keyOf(params), { sessionId, userId: requirePrincipal(req).userId });
    },
  );
  defineRoute(
    app,
    {
      method: "POST",
      path: "/api/experiments/:key/event",
      name: "experiments.event",
      security: routeSecurity("POST", { access }),
    },
    ({ req, params, body }) => {
      const input = parse(recordEventSchema, body);
      return recordUserEvent(db, keyOf(params), requirePrincipal(req).userId, input);
    },
  );
  defineRoute(
    app,
    {
      method: "GET",
      path: "/api/experiments/:key/results",
      name: "experiments.results",
      security: routeSecurity("GET", { access: "admin" }),
    },
    async ({ params }) => ({ results: await getExperimentResults(db, keyOf(params)) }),
  );
  return app;
}
