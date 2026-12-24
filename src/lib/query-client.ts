import { QueryClient } from "@tanstack/svelte-query";

const FIVE_MINUTES_MS = 1000 * 60 * 5;

export function createQueryClient() {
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
