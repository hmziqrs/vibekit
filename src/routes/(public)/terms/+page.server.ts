import { CURRENT_TERMS_VERSION } from "#lib/domains/users/terms.server.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = () => ({ version: CURRENT_TERMS_VERSION });
