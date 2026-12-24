import type { z } from "zod/v4";

import type { Deps } from "#lib/server/deps.server.ts";
import { defineRoute, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { ApiError } from "#lib/server/http/errors.server.ts";
import { requirePrincipal } from "#lib/server/http/principal.server.ts";
import { routeSecurity } from "#lib/server/http/route-meta.server.ts";

import { createExperimentSchema, listExperimentsSchema, updateExperimentSchema } from "./contract.ts";
import {
  createAudited,
  deleteAudited,
  experimentWithVariants,
  getExperimentResults,
  listExperiments,
  updateAudited,
} from "./service.server.ts";

const access = "admin";
const ROOT = "/api/admin/experiments";

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body ?? {});
  if (parsed.success) return parsed.data;
  const details = parsed.error.issues.map((issue) => ({ message: issue.message, path: issue.path.join(".") }));
  throw new ApiError(400, "bad_request", "Validation failed", details);
}

const actorOf = (request: Request) => requirePrincipal(request).userId;
const keyOf = (params: Record<string, string>) => params["key"] ?? "";

function mountReads(app: ApiApp, { db }: Deps): void {
  const security = routeSecurity("GET", { access });
  defineRoute(app, { method: "GET", path: ROOT, name: "experiments.admin.list", security }, async ({ query }) => {
    const parsed = listExperimentsSchema.safeParse(query);
    const options = parsed.success && parsed.data.status ? { status: parsed.data.status } : undefined;
    return { experiments: await listExperiments(db, options) };
  });
  defineRoute(app, { method: "GET", path: `${ROOT}/:key`, name: "experiments.admin.get", security }, ({ params }) =>
    experimentWithVariants(db, keyOf(params)),
  );
  defineRoute(
    app,
    { method: "GET", path: `${ROOT}/:key/results`, name: "experiments.admin.results", security },
    async ({ params }) => ({ results: await getExperimentResults(db, keyOf(params)) }),
  );
  defineRoute(
    app,
    { method: "GET", path: `${ROOT}/:key/variants`, name: "experiments.admin.variants", security },
    async ({ params }) => ({ variants: (await experimentWithVariants(db, keyOf(params))).variants }),
  );
}

function mountWrites(app: ApiApp, { db }: Deps): void {
  defineRoute(
    app,
    { method: "POST", path: ROOT, name: "experiments.admin.create", security: routeSecurity("POST", { access }) },
    async ({ req, body }) => {
      const experiment = await createAudited(db, actorOf(req), parse(createExperimentSchema, body));
      return Response.json(experiment, { status: 201 });
    },
  );
  defineRoute(
    app,
    {
      method: "PATCH",
      path: `${ROOT}/:key`,
      name: "experiments.admin.update",
      security: routeSecurity("PATCH", { access }),
    },
    ({ req, params, body }) => updateAudited(db, actorOf(req), keyOf(params), parse(updateExperimentSchema, body)),
  );
  defineRoute(
    app,
    {
      method: "DELETE",
      path: `${ROOT}/:key`,
      name: "experiments.admin.delete",
      security: routeSecurity("DELETE", { access }),
    },
    ({ req, params }) => deleteAudited(db, actorOf(req), keyOf(params)),
  );
}

export function mount(app: ApiApp, deps: Deps): ApiApp {
  mountReads(app, deps);
  mountWrites(app, deps);
  return app;
}
