import type { Deps } from "#lib/server/deps.server.ts";
import type { ApiApp } from "#lib/server/http/define-route.server.ts";
import type { JobModule } from "#lib/server/jobs/job-module.ts";

export interface ApiRouteModule {
  mount: (app: ApiApp, deps: Deps) => ApiApp;
}

export type SvelteKitModule = Record<string, unknown>;

export interface DomainJobModule {
  jobs: JobModule;
}

export function bundledApiModules(): Record<string, ApiRouteModule> {
  return import.meta.glob<ApiRouteModule>("/src/lib/domains/*/*routes.server.ts", { eager: true });
}

export function bundledSvelteKitModules(): Record<string, SvelteKitModule> {
  return import.meta.glob<SvelteKitModule>(
    ["/src/routes/api/**/+server.ts", "/src/routes/billing/webhooks/stripe/+server.ts"],
    { eager: true },
  );
}

export function bundledJobModules(): Record<string, DomainJobModule> {
  return import.meta.glob<DomainJobModule>("/src/lib/domains/*/jobs.server.ts", { eager: true });
}
