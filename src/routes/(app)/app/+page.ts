import { redirect } from "@sveltejs/kit";

import { extractLocaleFromUrl, localizeHref } from "#lib/paraglide/runtime.js";

import type { PageLoad } from "./$types";

export const load: PageLoad = ({ url }) => {
  redirect(307, localizeHref("/app/dashboard", { locale: extractLocaleFromUrl(url) }));
};
