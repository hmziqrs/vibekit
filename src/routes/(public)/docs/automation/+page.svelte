<script lang="ts">
  import RichBlocks from "@hmziqrs/brand-svelte/blocks/content/rich-blocks.svelte";
  import RichText from "@hmziqrs/brand-svelte/blocks/content/rich-text.svelte";
  import SitePage from "@hmziqrs/brand-svelte/blocks/site/site-page.svelte";
  import CodeBlock from "@hmziqrs/brand-svelte/components/code-block.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { buttonVariants } from "@hmziqrs/brand-svelte/ui/button";
  import { Card, CardContent, CardHeader, CardTitle } from "@hmziqrs/brand-svelte/ui/card";
  import { type } from "@hmziqrs/brand-core/recipes";

  import SmartLink from "#lib/app/smart-link.svelte";
  import { automationContent } from "#lib/domains/site-index/automation.ts";
  import { automation_manage_webhooks } from "#lib/paraglide/messages/automation_manage_webhooks.js";
  import { automation_tabs_label } from "#lib/paraglide/messages/automation_tabs_label.js";
  import { automation_title } from "#lib/paraglide/messages/automation_title.js";
  import { docs_get_key } from "#lib/paraglide/messages/docs_get_key.js";

  const content = automationContent();

  let activePlatform = $state("zapier");
</script>

{#snippet steps(title: string, list: string[], code?: string)}
  <Card>
    <CardHeader><CardTitle><h3>{title}</h3></CardTitle></CardHeader>
    <CardContent class="flex flex-col gap-4">
      <RichBlocks blocks={[["ol", list]]} />
      {#if code}<CodeBlock {code} />{/if}
    </CardContent>
  </Card>
{/snippet}

{#snippet intro(title: string, body: string)}
  <div class="flex flex-col gap-2">
    <h2 class={type.title}>{title}</h2>
    <p class="text-muted-foreground">{body}</p>
  </div>
{/snippet}

<SitePage title={automation_title()}>
  <div class="flex max-w-3xl flex-col gap-12">
    <div class="flex flex-col gap-8">
      <p class={type.lede}>{content.lede}</p>
      <div class="flex flex-wrap gap-3">
        <SmartLink href="/app/settings/api-keys" class={buttonVariants()}>{docs_get_key()}</SmartLink>
        <SmartLink href="/app/settings/webhooks" class={buttonVariants({ variant: "outline" })}>
          {automation_manage_webhooks()}
        </SmartLink>
      </div>
    </div>

    <TabStrip label={automation_tabs_label()} items={content.platforms} value={activePlatform} onvaluechange={(value) => (activePlatform = value)}>
      {#snippet panel(item)}
        {#each content.platforms.filter((platform) => platform.value === item.value) as platform (platform.value)}
          <div class="flex flex-col gap-6">
            {@render intro(platform.title, platform.body)}
            {@render steps(platform.triggerTitle, platform.triggers)}
            {@render steps(platform.actionTitle, platform.actions, platform.actionCode)}
            {#if platform.example}
              <Card>
                <CardHeader><CardTitle><h3>{platform.example.title}</h3></CardTitle></CardHeader>
                <CardContent class="flex flex-col gap-3">
                  {#if platform.example.body}<p class="text-sm text-muted-foreground">{platform.example.body}</p>{/if}
                  <CodeBlock code={platform.example.code} lang={platform.example.language} />
                </CardContent>
              </Card>
            {/if}
          </div>
        {/each}
      {/snippet}
    </TabStrip>

    <section class="flex flex-col gap-4">
      <h2 class={type.title}>{content.triggersTitle}</h2>
      <p class="text-muted-foreground"><RichText text={content.triggersBody} /></p>
      <ul class="grid gap-2 sm:grid-cols-3">
        {#each content.events as event (event)}
          <li class="font-mono text-xs text-brand-ink" dir="ltr">{event}</li>
        {/each}
      </ul>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class={type.title}>{content.manifestTitle}</h2>
      <p class="text-muted-foreground">{content.manifestBody}</p>
      <CodeBlock code={content.manifest} />
      <p class={type.small}>{content.manifestNote}</p>
    </section>
  </div>
</SitePage>
