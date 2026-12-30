import { requireUser } from "#lib/domains/auth/page-guard.server.ts";

import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = (event) => {
  event.depends("app:auth");
  requireUser(event);
  return { vapidPublicKey: event.locals.deps.env.vapid?.publicKey ?? null };
};
