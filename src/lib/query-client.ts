import { QueryClient } from "@tanstack/svelte-query";

import { browser } from "$app/env";

const FIVE_MINUTES_MS = 1000 * 60 * 5;

let browserClient: QueryClient | undefined;

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        retry: 1,
        staleTime: FIVE_MINUTES_MS,
      },
    },
  });
}

export function sharedQueryClient() {
  if (!browser) return createQueryClient();
  return (browserClient ??= createQueryClient());
}
