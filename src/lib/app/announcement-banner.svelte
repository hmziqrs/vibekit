<script lang="ts">
  import Banner from "@hmziqrs/brand-svelte/components/banner.svelte";
  import { createQuery } from "@tanstack/svelte-query";
  import { SvelteSet } from "svelte/reactivity";

  import { announcement_dismiss } from "#lib/paraglide/messages/announcement_dismiss.js";

  interface Announcement {
    id: string;
    message: string;
    type: "critical" | "info" | "warning";
  }

  const tones = { critical: "destructive", info: "info", warning: "warning" } as const;
  const dismissed = new SvelteSet<string>();

  const query = createQuery(() => ({
    queryKey: ["announcements"],
    queryFn: async (): Promise<{ announcements: Announcement[] }> => {
      const res = await fetch("/api/announcements");
      if (!res.ok) return { announcements: [] };
      return (await res.json()) as { announcements: Announcement[] };
    },
    staleTime: 60_000,
  }));

  const visible = $derived((query.data?.announcements ?? []).filter((item) => !dismissed.has(item.id)));
</script>

{#each visible as item (item.id)}
  <Banner
    variant="bar"
    tone={tones[item.type]}
    title={item.message}
    dismissible
    labels={{ dismiss: announcement_dismiss() }}
    ondismiss={() => dismissed.add(item.id)}
  />
{/each}
