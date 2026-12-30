<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import SitePage from "@hmziqrs/brand-svelte/blocks/site/site-page.svelte";
  import { buttonVariants } from "@hmziqrs/brand-svelte/ui/button";
  import { Card, CardContent, CardHeader, CardTitle } from "@hmziqrs/brand-svelte/ui/card";
  import { type } from "@hmziqrs/brand-core/recipes";

  import SmartLink from "#lib/app/smart-link.svelte";
  import { about_auth_desc } from "#lib/paraglide/messages/about_auth_desc.js";
  import { about_bun_desc } from "#lib/paraglide/messages/about_bun_desc.js";
  import { about_cta_body } from "#lib/paraglide/messages/about_cta_body.js";
  import { about_cta_title } from "#lib/paraglide/messages/about_cta_title.js";
  import { about_mission } from "#lib/paraglide/messages/about_mission.js";
  import { about_open_body } from "#lib/paraglide/messages/about_open_body.js";
  import { about_open_title } from "#lib/paraglide/messages/about_open_title.js";
  import { about_paraglide_desc } from "#lib/paraglide/messages/about_paraglide_desc.js";
  import { about_sqlite_desc } from "#lib/paraglide/messages/about_sqlite_desc.js";
  import { about_stack_title } from "#lib/paraglide/messages/about_stack_title.js";
  import { about_sveltekit_desc } from "#lib/paraglide/messages/about_sveltekit_desc.js";
  import { about_tailwind_desc } from "#lib/paraglide/messages/about_tailwind_desc.js";
  import { about_tanstack_desc } from "#lib/paraglide/messages/about_tanstack_desc.js";
  import { about_title } from "#lib/paraglide/messages/about_title.js";
  import { about_title_accent } from "#lib/paraglide/messages/about_title_accent.js";
  import { home_cta_start } from "#lib/paraglide/messages/home_cta_start.js";

  const stack = [
    { name: "SvelteKit", desc: about_sveltekit_desc() },
    { name: "Bun", desc: about_bun_desc() },
    { name: "SQLite / Drizzle", desc: about_sqlite_desc() },
    { name: "Better Auth", desc: about_auth_desc() },
    { name: "Tailwind CSS", desc: about_tailwind_desc() },
    { name: "TanStack", desc: about_tanstack_desc() },
    { name: "Paraglide JS", desc: about_paraglide_desc() },
  ];
</script>

<SitePage title={about_title()} accent={about_title_accent()}>
  <div class="flex flex-col gap-16">
    <p class={[type.lede, "max-w-2xl"]}>{about_mission()}</p>

    <section class="flex flex-col gap-6">
      <h2 class={type.title}>{about_stack_title()}</h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {#each stack as item (item.name)}
          <Card>
            <CardHeader><CardTitle><h3>{item.name}</h3></CardTitle></CardHeader>
            <CardContent><p class="text-sm text-muted-foreground">{item.desc}</p></CardContent>
          </Card>
        {/each}
      </div>
    </section>

    <section class="flex max-w-2xl flex-col gap-4">
      <h2 class={type.title}>{about_open_title()}</h2>
      <p class="text-muted-foreground">{about_open_body()}</p>
    </section>
  </div>
</SitePage>

<Section band="orange" title={about_cta_title()}>
  <p class="max-w-prose text-muted-foreground">{about_cta_body()}</p>
  <div class="flex flex-wrap gap-3">
    <SmartLink href="/register" fallback="/app" class={buttonVariants({ size: "lg" })}>{home_cta_start()}</SmartLink>
  </div>
</Section>
