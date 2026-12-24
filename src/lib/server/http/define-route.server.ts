import type { Hyper } from "#hyper/hyper.ts";
import type { HandlerReturn, Route } from "#hyper/types.ts";
import { track } from "#lib/server/http/inflight.server.ts";
import { isRouteSecurity, type RouteMethod, type RouteSecurity } from "#lib/server/http/route-meta.server.ts";

export type ApiApp = Hyper;

export interface RouteContext {
  readonly req: Request;
  readonly url: URL;
  readonly params: Record<string, string>;
  readonly query: Record<string, string>;
  readonly body: unknown;
}

export interface RouteDefinition {
  method: RouteMethod;
  path: string;
  name: string;
  security: RouteSecurity;
}

type Handler = (context: RouteContext) => HandlerReturn | Promise<HandlerReturn>;

type Register = (path: string, options: { meta: Record<string, unknown> }, handler: Handler) => unknown;

const names = new WeakMap<ApiApp, Set<string>>();
const entered = new WeakSet<Request>();

export function hasEntered(request: Request): boolean {
  return entered.has(request);
}

export function defineRoute(app: ApiApp, definition: RouteDefinition, handler: Handler): void {
  const { method, path, name, security } = definition;
  const taken = names.get(app) ?? new Set<string>();
  if (taken.has(name)) throw new Error(`Two routes are named ${name}`);
  names.set(app, taken.add(name));
  const verb = method.toLowerCase() as Lowercase<RouteMethod>;
  const register = app[verb] as unknown as Register;
  const meta = { name, security, timeoutMs: security.timeoutMs };
  register.call(app, path, { meta }, (context) =>
    track(() => {
      entered.add(context.req);
      return handler(context);
    }),
  );
}

export function routeSecurityOf(route: Route): RouteSecurity | undefined {
  const { security } = route.meta;
  return isRouteSecurity(security) ? security : undefined;
}
