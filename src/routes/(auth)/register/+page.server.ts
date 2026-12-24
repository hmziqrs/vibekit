import { loadProviders } from "#src/routes/(auth)/providers.server.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = loadProviders;
