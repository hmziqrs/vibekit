import { HyperError } from "#hyper/error.ts";
import { Hyper } from "#hyper/hyper.ts";
import type { Deps } from "#lib/server/deps.server.ts";
import { markMalformed } from "#lib/server/http/api-response.server.ts";
import { hasEntered, type ApiApp } from "#lib/server/http/define-route.server.ts";
import { bundledApiModules, type ApiRouteModule } from "#lib/server/http/route-modules.server.ts";
import { createLogger } from "#lib/server/logger.ts";

const logger = createLogger("api");

function isParseFailure(error: unknown, request: Request): boolean {
  if (error instanceof URIError) return true;
  const type = request.headers.get("content-type")?.toLowerCase() ?? "";
  return error instanceof TypeError && type.startsWith("multipart/form-data") && !hasEntered(request);
}

function reportFailure({ error, req }: { error: unknown; req: Request }): void {
  if (error instanceof HyperError && error.status < 500) return;
  if (isParseFailure(error, req)) {
    markMalformed(req);
    return;
  }
  logger.error("Unexpected error", { error, path: new URL(req.url).pathname });
}

export function createApi(deps: Deps, modules: Record<string, ApiRouteModule>): ApiApp {
  const app: ApiApp = new Hyper({
    security: { bodyLimitBytes: deps.env.bodyLimitBytes, headers: false, hstsEnv: false },
  });
  app.plugin({ name: "report-failures", request: { onError: reportFailure } });
  for (const key of Object.keys(modules).sort()) modules[key]?.mount(app, deps);
  return app;
}

const mounted = new WeakMap<Deps, ApiApp>();

export function mountedApi(deps: Deps): ApiApp {
  let app = mounted.get(deps);
  if (!app) {
    app = createApi(deps, bundledApiModules());
    mounted.set(deps, app);
  }
  return app;
}
