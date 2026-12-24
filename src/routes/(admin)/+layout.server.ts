import { requireAdmin } from "#lib/domains/auth/page-guard.server.ts";

import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = (event) => {
  event.depends("app:auth");
  requireAdmin(event);
};
