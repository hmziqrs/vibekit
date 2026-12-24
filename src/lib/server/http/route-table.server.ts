import { Router } from "#hyper/router.ts";
import type { HttpMethod, Route } from "#hyper/types.ts";
import { routeSecurityOf, type ApiApp } from "#lib/server/http/define-route.server.ts";
import type { SvelteKitModule } from "#lib/server/http/route-modules.server.ts";
import { isRouteSecurity, type RouteSecurity } from "#lib/server/http/route-meta.server.ts";
import { SVELTEKIT_ROUTES, type SvelteKitRoute } from "#lib/server/http/sveltekit-routes.server.ts";

const METHODS: readonly HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];

export interface Target {
  kind: "hyper" | "sveltekit";
  matched: boolean;
  security: RouteSecurity | undefined;
}

export interface Lookup {
  method: string;
  pathname: string;
  routeId: string | null;
}

export interface RouteTable {
  locate(lookup: Lookup): Target | null;
}

interface PathEntry {
  method: HttpMethod;
  path: string;
  entry: SvelteKitRoute;
}

export function createRouteTable(api: ApiApp, modules: Record<string, SvelteKitModule>): RouteTable {
  const hyperRoutes = new Router<Route>();
  for (const route of api.routeList) hyperRoutes.add(route);

  const patterns = new Router<PathEntry & Route>();
  for (const entry of SVELTEKIT_ROUTES) {
    patterns.add({ method: entry.method, path: entry.path, entry } as unknown as PathEntry & Route);
  }

  function declares(router: Router<Route>, pathname: string): boolean {
    return METHODS.some((method) => router.find(method, pathname) !== null);
  }

  function svelteKitEntry({ pathname, routeId }: Lookup): SvelteKitRoute | undefined {
    const template = routeId?.replace(/\[([^\]]+)\]/g, ":$1");
    const byId = SVELTEKIT_ROUTES.find((route) => route.path === template);
    if (byId) return byId;
    return patterns.find("POST", pathname)?.route.entry;
  }

  function locate(lookup: Lookup): Target | null {
    const { method, pathname } = lookup;
    const entry = svelteKitEntry(lookup);
    const module = entry && modules[entry.module];
    if (entry && module) {
      const security = isRouteSecurity(module["_security"]) ? module["_security"] : undefined;
      return { kind: "sveltekit", matched: entry.method === method, security };
    }
    const match = hyperRoutes.find(method as HttpMethod, pathname);
    if (match) return { kind: "hyper", matched: true, security: routeSecurityOf(match.route) };
    return declares(hyperRoutes, pathname) ? { kind: "hyper", matched: false, security: undefined } : null;
  }

  return { locate };
}
