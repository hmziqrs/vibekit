<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import SitePage from "@hmziqrs/brand-svelte/blocks/site/site-page.svelte";
  import { buttonVariants } from "@hmziqrs/brand-svelte/ui/button";
  import { Card, CardContent, CardHeader, CardTitle } from "@hmziqrs/brand-svelte/ui/card";
  import { type } from "@hmziqrs/brand-core/recipes";

  import SmartLink from "#lib/app/smart-link.svelte";
  import { aboutContent } from "#lib/domains/site-index/about.ts";
  import { about_title } from "#lib/paraglide/messages/about_title.js";
  import { about_title_accent } from "#lib/paraglide/messages/about_title_accent.js";
  import { home_cta_start } from "#lib/paraglide/messages/home_cta_start.js";

  const about = aboutContent();
</script>

<SitePage title={about_title()} accent={about_title_accent()}>
  <div class="flex flex-col gap-16">
    <p class={[type.lede, "max-w-2xl"]}>{about.mission}</p>

    <section class="flex flex-col gap-6">
      <h2 class={type.title}>{about.stackTitle}</h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {#each about.stack as item (item.name)}
          <Card>
            <CardHeader><CardTitle><h3>{item.name}</h3></CardTitle></CardHeader>
            <CardContent><p class="text-sm text-muted-foreground">{item.desc}</p></CardContent>
          </Card>
        {/each}
      </div>
    </section>

    <section class="flex max-w-2xl flex-col gap-4">
      <h2 class={type.title}>{about.openTitle}</h2>
      <p class="text-muted-foreground">{about.openBody}</p>
    </section>
  </div>
</SitePage>

<Section band="orange" title={about.ctaTitle}>
  <p class="max-w-prose text-muted-foreground">{about.ctaBody}</p>
  <div class="flex flex-wrap gap-3">
    <SmartLink href="/register" fallback="/app" class={buttonVariants({ size: "lg" })}>{home_cta_start()}</SmartLink>
  </div>
</Section>
