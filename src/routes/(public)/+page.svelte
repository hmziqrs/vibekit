<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import HeroShell from "@hmziqrs/brand-svelte/blocks/site/hero-shell.svelte";
  import Bento from "@hmziqrs/brand-svelte/components/bento.svelte";
  import CodeBlock from "@hmziqrs/brand-svelte/components/code-block.svelte";
  import ProductWindow from "@hmziqrs/brand-svelte/components/product-window.svelte";
  import ThemedImage from "@hmziqrs/brand-svelte/components/themed-image.svelte";
  import StepCards from "@hmziqrs/brand-svelte/components/step-cards.svelte";
  import { Button, buttonVariants } from "@hmziqrs/brand-svelte/ui/button";
  import { Card, CardContent, CardHeader, CardTitle } from "@hmziqrs/brand-svelte/ui/card";
  import { type } from "@hmziqrs/brand-core/recipes";
  import CodeXml from "@lucide/svelte/icons/code-xml";
  import Database from "@lucide/svelte/icons/database";
  import Lock from "@lucide/svelte/icons/lock";
  import Newspaper from "@lucide/svelte/icons/newspaper";
  import Rocket from "@lucide/svelte/icons/rocket";
  import Server from "@lucide/svelte/icons/server";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";

  import SmartLink from "#lib/app/smart-link.svelte";
  import appDark from "#lib/assets/home/app-dark.webp";
  import appLight from "#lib/assets/home/app-light.webp";
  import { home_admin_body } from "#lib/paraglide/messages/home_admin_body.js";
  import { home_admin_title } from "#lib/paraglide/messages/home_admin_title.js";
  import { home_auth_body } from "#lib/paraglide/messages/home_auth_body.js";
  import { home_auth_lead } from "#lib/paraglide/messages/home_auth_lead.js";
  import { home_auth_title } from "#lib/paraglide/messages/home_auth_title.js";
  import { home_blog_body } from "#lib/paraglide/messages/home_blog_body.js";
  import { home_blog_title } from "#lib/paraglide/messages/home_blog_title.js";
  import { home_cta_github } from "#lib/paraglide/messages/home_cta_github.js";
  import { home_cta_lede } from "#lib/paraglide/messages/home_cta_lede.js";
  import { home_cta_license } from "#lib/paraglide/messages/home_cta_license.js";
  import { home_cta_start } from "#lib/paraglide/messages/home_cta_start.js";
  import { home_cta_title } from "#lib/paraglide/messages/home_cta_title.js";
  import { home_db_setup_body } from "#lib/paraglide/messages/home_db_setup_body.js";
  import { home_deploy_body } from "#lib/paraglide/messages/home_deploy_body.js";
  import { home_deploy_title } from "#lib/paraglide/messages/home_deploy_title.js";
  import { home_features_title } from "#lib/paraglide/messages/home_features_title.js";
  import { home_hero_image_alt } from "#lib/paraglide/messages/home_hero_image_alt.js";
  import { home_hero_inside } from "#lib/paraglide/messages/home_hero_inside.js";
  import { home_hero_lede } from "#lib/paraglide/messages/home_hero_lede.js";
  import { home_hero_note } from "#lib/paraglide/messages/home_hero_note.js";
  import { home_hero_start } from "#lib/paraglide/messages/home_hero_start.js";
  import { home_hero_title_accent } from "#lib/paraglide/messages/home_hero_title_accent.js";
  import { home_hero_title_start } from "#lib/paraglide/messages/home_hero_title_start.js";
  import { home_sqlite_body } from "#lib/paraglide/messages/home_sqlite_body.js";
  import { home_sqlite_title } from "#lib/paraglide/messages/home_sqlite_title.js";
  import { home_step_build_body } from "#lib/paraglide/messages/home_step_build_body.js";
  import { home_step_build_title } from "#lib/paraglide/messages/home_step_build_title.js";
  import { home_step_build_word } from "#lib/paraglide/messages/home_step_build_word.js";
  import { home_step_clone_body } from "#lib/paraglide/messages/home_step_clone_body.js";
  import { home_step_clone_title } from "#lib/paraglide/messages/home_step_clone_title.js";
  import { home_step_clone_word } from "#lib/paraglide/messages/home_step_clone_word.js";
  import { home_step_db_title } from "#lib/paraglide/messages/home_step_db_title.js";
  import { home_step_db_word } from "#lib/paraglide/messages/home_step_db_word.js";
  import { home_steps_title } from "#lib/paraglide/messages/home_steps_title.js";
  import { home_types_body } from "#lib/paraglide/messages/home_types_body.js";
  import { home_types_title } from "#lib/paraglide/messages/home_types_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import site from "#lib/site.ts";

  const REPOSITORY = "https://github.com/hmziqrs/vibekit";

  const tiles = [
    { icon: Lock, title: home_auth_title(), body: `${home_auth_lead()} ${home_auth_body()}`, span: "md:col-span-4 lg:col-span-4" },
    { icon: Database, title: home_sqlite_title(), body: home_sqlite_body(), span: "md:col-span-2 lg:col-span-2" },
    { icon: ShieldCheck, title: home_admin_title(), body: home_admin_body(), span: "md:col-span-2 lg:col-span-2" },
    { icon: Newspaper, title: home_blog_title(), body: home_blog_body(), span: "md:col-span-4 lg:col-span-4" },
    { icon: CodeXml, title: home_types_title(), body: home_types_body(), span: "md:col-span-2 lg:col-span-3" },
    { icon: Server, title: home_deploy_title(), body: home_deploy_body(), span: "md:col-span-2 lg:col-span-3" },
  ];

  const steps = [
    { word: home_step_clone_word(), title: home_step_clone_title(), body: home_step_clone_body() },
    { word: home_step_db_word(), title: home_step_db_title(), body: home_db_setup_body() },
    { word: home_step_build_word(), title: home_step_build_title(), body: home_step_build_body() },
  ];

  const commands = [
    `git clone ${REPOSITORY}.git\ncd vibekit\nbun install`,
    "cp .env.example .env\nbun run db:migrate",
    "bun run dev",
  ];
</script>

<HeroShell class="py-16 lg:py-24">
  {#snippet heading()}
    <h1 class={type.headline}>{home_hero_title_start()} <span class="text-brand-ink">{home_hero_title_accent()}</span></h1>
  {/snippet}
  {#snippet lede()}
    <p class={type.lede}>{home_hero_lede()}</p>
  {/snippet}
  {#snippet actions()}
    <div class="flex flex-wrap gap-3">
      <SmartLink href="/register" fallback="/app" class={buttonVariants({ size: "lg" })}>
        <Rocket class="size-4" aria-hidden="true" />
        {home_hero_start()}
      </SmartLink>
      <Button href="#features" variant="outline" size="lg">{home_hero_inside()}</Button>
    </div>
  {/snippet}
  {#snippet note()}
    <p class={type.small}>{home_hero_note()}</p>
  {/snippet}
  {#snippet aside()}
    <ProductWindow title={site.name}>
      <ThemedImage
        image={{ src: appLight, alt: home_hero_image_alt(), width: 1280, height: 800 }}
        dark={appDark}
        loading="eager"
        fetchpriority="high"
      />
    </ProductWindow>
  {/snippet}
</HeroShell>

<Section id="features" title={home_features_title()} pad="section">
  <Bento>
    {#each tiles as tile (tile.title)}
      <Card class={tile.span}>
        <CardHeader>
          <tile.icon class="size-6 text-brand-ink" aria-hidden="true" />
          <CardTitle><h3>{tile.title}</h3></CardTitle>
        </CardHeader>
        <CardContent><p class="text-sm text-muted-foreground">{tile.body}</p></CardContent>
      </Card>
    {/each}
  </Bento>
</Section>

<Section title={home_steps_title()} pad="section">
  <StepCards {steps}>
    {#snippet demo(index: number)}
      <CodeBlock code={commands[index]} lang="bash" class="w-full min-w-0" />
    {/snippet}
  </StepCards>
</Section>

<Section band="orange" title={home_cta_title()}>
  <p class="max-w-prose text-muted-foreground">{home_cta_lede()}</p>
  <div class="flex flex-wrap gap-3">
    <Button href={localizeHref("/register")} size="lg">{home_cta_start()}</Button>
    <Button href={REPOSITORY} target="_blank" rel="noopener noreferrer" variant="outline" size="lg">{home_cta_github()}</Button>
  </div>
  <p class={type.small}>{home_cta_license()}</p>
</Section>
