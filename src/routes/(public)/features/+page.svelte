<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import SitePage from "@hmziqrs/brand-svelte/blocks/site/site-page.svelte";
  import Bento from "@hmziqrs/brand-svelte/components/bento.svelte";
  import { buttonVariants } from "@hmziqrs/brand-svelte/ui/button";
  import { Card, CardContent, CardHeader, CardTitle } from "@hmziqrs/brand-svelte/ui/card";
  import { type } from "@hmziqrs/brand-core/recipes";
  import CodeXml from "@lucide/svelte/icons/code-xml";
  import Database from "@lucide/svelte/icons/database";
  import Languages from "@lucide/svelte/icons/languages";
  import Lock from "@lucide/svelte/icons/lock";
  import Newspaper from "@lucide/svelte/icons/newspaper";
  import Server from "@lucide/svelte/icons/server";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import Terminal from "@lucide/svelte/icons/terminal";

  import SmartLink from "#lib/app/smart-link.svelte";
  import { features_admin_body } from "#lib/paraglide/messages/features_admin_body.js";
  import { features_admin_title } from "#lib/paraglide/messages/features_admin_title.js";
  import { features_auth_body } from "#lib/paraglide/messages/features_auth_body.js";
  import { features_auth_title } from "#lib/paraglide/messages/features_auth_title.js";
  import { features_blog_title } from "#lib/paraglide/messages/features_blog_title.js";
  import { features_cache_body } from "#lib/paraglide/messages/features_cache_body.js";
  import { features_cta_body } from "#lib/paraglide/messages/features_cta_body.js";
  import { features_cta_title } from "#lib/paraglide/messages/features_cta_title.js";
  import { features_db_title } from "#lib/paraglide/messages/features_db_title.js";
  import { features_deploy_body } from "#lib/paraglide/messages/features_deploy_body.js";
  import { features_deploy_title } from "#lib/paraglide/messages/features_deploy_title.js";
  import { features_dx_body } from "#lib/paraglide/messages/features_dx_body.js";
  import { features_dx_title } from "#lib/paraglide/messages/features_dx_title.js";
  import { features_i18n_body } from "#lib/paraglide/messages/features_i18n_body.js";
  import { features_i18n_title } from "#lib/paraglide/messages/features_i18n_title.js";
  import { features_orm_body } from "#lib/paraglide/messages/features_orm_body.js";
  import { features_title } from "#lib/paraglide/messages/features_title.js";
  import { features_title_accent } from "#lib/paraglide/messages/features_title_accent.js";
  import { features_types_body } from "#lib/paraglide/messages/features_types_body.js";
  import { features_types_title } from "#lib/paraglide/messages/features_types_title.js";
  import { home_cta_license } from "#lib/paraglide/messages/home_cta_license.js";
  import { home_cta_start } from "#lib/paraglide/messages/home_cta_start.js";

  const features = [
    { icon: Lock, title: features_auth_title(), body: features_auth_body() },
    { icon: Database, title: features_db_title(), body: features_orm_body() },
    { icon: ShieldCheck, title: features_admin_title(), body: features_admin_body() },
    { icon: Newspaper, title: features_blog_title(), body: features_cache_body() },
    { icon: CodeXml, title: features_types_title(), body: features_types_body() },
    { icon: Languages, title: features_i18n_title(), body: features_i18n_body() },
    { icon: Server, title: features_deploy_title(), body: features_deploy_body() },
    { icon: Terminal, title: features_dx_title(), body: features_dx_body() },
  ];
</script>

<SitePage title={features_title()} accent={features_title_accent()}>
  <Bento>
    {#each features as feature (feature.title)}
      <Card class="md:col-span-2 lg:col-span-3">
        <CardHeader>
          <feature.icon class="size-6 text-brand-ink" aria-hidden="true" />
          <CardTitle><h2>{feature.title}</h2></CardTitle>
        </CardHeader>
        <CardContent><p class="text-sm text-muted-foreground">{feature.body}</p></CardContent>
      </Card>
    {/each}
  </Bento>
</SitePage>

<Section band="orange" title={features_cta_title()}>
  <p class="max-w-prose text-muted-foreground">{features_cta_body()}</p>
  <div class="flex flex-wrap gap-3">
    <SmartLink href="/register" fallback="/app" class={buttonVariants({ size: "lg" })}>{home_cta_start()}</SmartLink>
  </div>
  <p class={type.small}>{home_cta_license()}</p>
</Section>
