import { defineParams } from "@sveltejs/kit/params";

import { PUBLIC_PAGES } from "#lib/domains/site-index/pages.ts";

export const params = defineParams({
  textPage: (param) => (PUBLIC_PAGES.some((page) => page.twin && page.path === `/${param}`) ? param : undefined),
});
