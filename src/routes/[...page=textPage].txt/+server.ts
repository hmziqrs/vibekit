import { textTwin, textTwinParams } from "#lib/domains/site-index/text-pages.server.ts";
import { CURRENT_TERMS_VERSION } from "#lib/domains/users/terms.server.ts";
import { getLocale } from "#lib/paraglide/runtime.js";

import type { RequestHandler } from "./$types";

export const prerender = true;
export const entries = textTwinParams;

export const GET: RequestHandler = ({ params }) =>
  textTwin("txt", `/${params.page}`, { locale: getLocale(), termsVersion: CURRENT_TERMS_VERSION });
