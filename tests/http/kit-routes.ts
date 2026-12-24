import {
  createUser,
  handleRequest,
  loadModules,
  ORIGIN,
  sessionCookie,
  type SendOptions,
} from "#root/tests/http/gateway-harness.ts";

import { SVELTEKIT_ROUTES } from "#lib/server/http/sveltekit-routes.server.ts";

interface KitEvent {
  request: Request;
  url: URL;
  params: Record<string, string>;
  locals: unknown;
}

type Handler = (event: KitEvent) => Promise<unknown>;

const endpoints = {
  ...(await loadModules<{ POST: Handler }>("src/routes/api/**/+server.ts")),
  ...(await loadModules<{ POST: Handler }>("src/routes/billing/webhooks/stripe/+server.ts")),
};

export const actionModules = await loadModules<{ actions?: { default: Handler } }>("src/routes/**/+page.server.ts");

export const ACTION_PATHS = Object.entries(actionModules)
  .filter(([, module]) => module.actions)
  .map(([file]) => {
    const routeId = file.slice("/src/routes".length, -"/+page.server.ts".length);
    return { file, routeId, path: routeId.replace(/\/\([^)]+\)/g, "") };
  });

export const ENDPOINT_PATHS = SVELTEKIT_ROUTES.map((route) => ({
  ...route,
  routeId: route.path.replace(/:(\w+)/g, "[$1]"),
  concrete: route.path.replace(":id", "missing"),
  pattern: new RegExp(`^${route.path.replace(":id", "([^/]+)")}$`),
}));

export interface KitCall {
  response: Response;
  reached: boolean;
}

export async function call(path: string, init: RequestInit, options: SendOptions = {}): Promise<KitCall> {
  const url = new URL(path, ORIGIN);
  const endpoint = ENDPOINT_PATHS.find((route) => route.pattern.test(url.pathname));
  const action = ACTION_PATHS.find((route) => route.path === url.pathname);
  let reached = false;
  const resolve = async (event: KitEvent): Promise<Response> => {
    reached = true;
    if (endpoint) {
      const handler = endpoints[endpoint.module]?.POST;
      if (!handler) throw new Error(`No handler for ${path}`);
      return (await handler({ ...event, params: { id: endpoint.pattern.exec(url.pathname)?.[1] ?? "" } })) as Response;
    }
    const handler = action && actionModules[action.file]?.actions?.default;
    if (!handler) return new Response("Not Found", { status: 404 });
    const result = (await handler(event)) as { status?: number; data?: unknown };
    return Response.json(result.data ?? result, { status: result.status ?? 200 });
  };
  const routeId = endpoint?.routeId ?? action?.routeId;
  const response = await handleRequest(new Request(`${ORIGIN}${path}`, init), {
    ...options,
    ...(routeId ? { routeId } : {}),
    resolve,
  });
  return { response, reached };
}

export function adminHeaders(): Record<string, string> {
  return { cookie: sessionCookie(createUser({ role: "admin", twoFactorEnabled: true })), origin: ORIGIN };
}
