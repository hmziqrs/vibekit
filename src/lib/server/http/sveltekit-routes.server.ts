import type { RouteMethod } from "#lib/server/http/route-meta.server.ts";

export interface SvelteKitRoute {
  method: RouteMethod;
  path: string;
  module: string;
}

function post(path: string): SvelteKitRoute {
  const directory = path.replace(/:(\w+)/g, "[$1]");
  return { method: "POST", path, module: `/src/routes${directory}/+server.ts` };
}

export const SVELTEKIT_ROUTES: SvelteKitRoute[] = [
  post("/api/billing/webhooks/stripe"),
  post("/billing/webhooks/stripe"),
  post("/api/upload-avatar"),
  post("/api/uploads/session"),
  post("/api/uploads/session/:id/chunk"),
  post("/api/uploads/session/:id/complete"),
  post("/api/blog/upload"),
  post("/api/admin/upload"),
  post("/api/admin/media/upload"),
];
