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
  import { automation_discovery_body } from "#lib/paraglide/messages/automation_discovery_body.js";
  import { automation_discovery_title } from "#lib/paraglide/messages/automation_discovery_title.js";
  import { automation_lede } from "#lib/paraglide/messages/automation_lede.js";
  import { automation_make_action_1 } from "#lib/paraglide/messages/automation_make_action_1.js";
  import { automation_make_action_2 } from "#lib/paraglide/messages/automation_make_action_2.js";
  import { automation_make_action_3 } from "#lib/paraglide/messages/automation_make_action_3.js";
  import { automation_make_action_4 } from "#lib/paraglide/messages/automation_make_action_4.js";
  import { automation_make_action_title } from "#lib/paraglide/messages/automation_make_action_title.js";
  import { automation_make_body } from "#lib/paraglide/messages/automation_make_body.js";
  import { automation_make_title } from "#lib/paraglide/messages/automation_make_title.js";
  import { automation_make_trigger_1 } from "#lib/paraglide/messages/automation_make_trigger_1.js";
  import { automation_make_trigger_2 } from "#lib/paraglide/messages/automation_make_trigger_2.js";
  import { automation_make_trigger_3 } from "#lib/paraglide/messages/automation_make_trigger_3.js";
  import { automation_make_trigger_4 } from "#lib/paraglide/messages/automation_make_trigger_4.js";
  import { automation_make_trigger_title } from "#lib/paraglide/messages/automation_make_trigger_title.js";
  import { automation_manage_webhooks } from "#lib/paraglide/messages/automation_manage_webhooks.js";
  import { automation_manifest_body } from "#lib/paraglide/messages/automation_manifest_body.js";
  import { automation_manifest_note } from "#lib/paraglide/messages/automation_manifest_note.js";
  import { automation_manifest_title } from "#lib/paraglide/messages/automation_manifest_title.js";
  import { automation_n8n_action_1 } from "#lib/paraglide/messages/automation_n8n_action_1.js";
  import { automation_n8n_action_2 } from "#lib/paraglide/messages/automation_n8n_action_2.js";
  import { automation_n8n_action_3 } from "#lib/paraglide/messages/automation_n8n_action_3.js";
  import { automation_n8n_action_4 } from "#lib/paraglide/messages/automation_n8n_action_4.js";
  import { automation_n8n_action_title } from "#lib/paraglide/messages/automation_n8n_action_title.js";
  import { automation_n8n_body } from "#lib/paraglide/messages/automation_n8n_body.js";
  import { automation_n8n_title } from "#lib/paraglide/messages/automation_n8n_title.js";
  import { automation_n8n_trigger_1 } from "#lib/paraglide/messages/automation_n8n_trigger_1.js";
  import { automation_n8n_trigger_2 } from "#lib/paraglide/messages/automation_n8n_trigger_2.js";
  import { automation_n8n_trigger_3 } from "#lib/paraglide/messages/automation_n8n_trigger_3.js";
  import { automation_n8n_trigger_4 } from "#lib/paraglide/messages/automation_n8n_trigger_4.js";
  import { automation_n8n_trigger_title } from "#lib/paraglide/messages/automation_n8n_trigger_title.js";
  import { automation_payload_title } from "#lib/paraglide/messages/automation_payload_title.js";
  import { automation_tabs_label } from "#lib/paraglide/messages/automation_tabs_label.js";
  import { automation_title } from "#lib/paraglide/messages/automation_title.js";
  import { automation_triggers_body } from "#lib/paraglide/messages/automation_triggers_body.js";
  import { automation_triggers_title } from "#lib/paraglide/messages/automation_triggers_title.js";
  import { automation_zapier_action_1 } from "#lib/paraglide/messages/automation_zapier_action_1.js";
  import { automation_zapier_action_2 } from "#lib/paraglide/messages/automation_zapier_action_2.js";
  import { automation_zapier_action_3 } from "#lib/paraglide/messages/automation_zapier_action_3.js";
  import { automation_zapier_action_4 } from "#lib/paraglide/messages/automation_zapier_action_4.js";
  import { automation_zapier_action_title } from "#lib/paraglide/messages/automation_zapier_action_title.js";
  import { automation_zapier_body } from "#lib/paraglide/messages/automation_zapier_body.js";
  import { automation_zapier_title } from "#lib/paraglide/messages/automation_zapier_title.js";
  import { automation_zapier_trigger_1 } from "#lib/paraglide/messages/automation_zapier_trigger_1.js";
  import { automation_zapier_trigger_2 } from "#lib/paraglide/messages/automation_zapier_trigger_2.js";
  import { automation_zapier_trigger_3 } from "#lib/paraglide/messages/automation_zapier_trigger_3.js";
  import { automation_zapier_trigger_4 } from "#lib/paraglide/messages/automation_zapier_trigger_4.js";
  import { automation_zapier_trigger_title } from "#lib/paraglide/messages/automation_zapier_trigger_title.js";
  import { docs_get_key } from "#lib/paraglide/messages/docs_get_key.js";
  import site from "#lib/site.ts";

  const items = `${site.url}/api/items`;
  const manifest = `GET ${site.url}/api/automation/manifest`;

  let activePlatform = $state("zapier");
  const platforms = [
    { value: "zapier", label: "Zapier" },
    { value: "n8n", label: "n8n" },
    { value: "make", label: "Make (Integromat)" },
  ];

  const headers = `Authorization: Bearer vk_live_your_api_key
Content-Type: application/json`;

  const payload = `{
  "eventType": "blog.create",
  "webhookId": "019e1b69...",
  "occurredAt": 1715548800000,
  "data": {
    "id": "post-uuid",
    "title": "New Blog Post",
    "slug": "new-blog-post",
    "status": "published"
  }
}`;

  const events = [
    "blog.create",
    "blog.publish",
    "item.create",
    "item.update",
    "comment.create",
    "organization.create",
    "team.create",
    "user.update",
    "webhook.test",
  ];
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
      <p class={type.lede}>{automation_lede()}</p>
      <div class="flex flex-wrap gap-3">
        <SmartLink href="/app/settings/api-keys" class={buttonVariants()}>{docs_get_key()}</SmartLink>
        <SmartLink href="/app/settings/webhooks" class={buttonVariants({ variant: "outline" })}>
          {automation_manage_webhooks()}
        </SmartLink>
      </div>
    </div>

    <TabStrip label={automation_tabs_label()} items={platforms} value={activePlatform} onvaluechange={(value) => (activePlatform = value)}>
      {#snippet panel(item)}
        <div class="flex flex-col gap-6">
          {#if item.value === "zapier"}
            {@render intro(automation_zapier_title(), automation_zapier_body())}
            {@render steps(automation_zapier_trigger_title(), [automation_zapier_trigger_1(), automation_zapier_trigger_2(), automation_zapier_trigger_3(), automation_zapier_trigger_4()])}
            {@render steps(automation_zapier_action_title(), [automation_zapier_action_1(), automation_zapier_action_2(), automation_zapier_action_3(), automation_zapier_action_4()], headers)}
            <Card>
              <CardHeader><CardTitle><h3>{automation_payload_title()}</h3></CardTitle></CardHeader>
              <CardContent><CodeBlock code={payload} lang="json" /></CardContent>
            </Card>
          {:else if item.value === "n8n"}
            {@render intro(automation_n8n_title(), automation_n8n_body())}
            {@render steps(automation_n8n_trigger_title(), [automation_n8n_trigger_1(), automation_n8n_trigger_2(), automation_n8n_trigger_3(), automation_n8n_trigger_4()])}
            {@render steps(automation_n8n_action_title(), [automation_n8n_action_1(), automation_n8n_action_2({ url: items }), automation_n8n_action_3(), automation_n8n_action_4()])}
            <Card>
              <CardHeader><CardTitle><h3>{automation_discovery_title()}</h3></CardTitle></CardHeader>
              <CardContent class="flex flex-col gap-3">
                <p class="text-sm text-muted-foreground">{automation_discovery_body()}</p>
                <CodeBlock code={manifest} />
              </CardContent>
            </Card>
          {:else}
            {@render intro(automation_make_title(), automation_make_body())}
            {@render steps(automation_make_trigger_title(), [automation_make_trigger_1(), automation_make_trigger_2(), automation_make_trigger_3(), automation_make_trigger_4()])}
            {@render steps(automation_make_action_title(), [automation_make_action_1(), automation_make_action_2(), automation_make_action_3(), automation_make_action_4()])}
          {/if}
        </div>
      {/snippet}
    </TabStrip>

    <section class="flex flex-col gap-4">
      <h2 class={type.title}>{automation_triggers_title()}</h2>
      <p class="text-muted-foreground"><RichText text={automation_triggers_body()} /></p>
      <ul class="grid gap-2 sm:grid-cols-3">
        {#each events as event (event)}
          <li class="font-mono text-xs text-brand-ink" dir="ltr">{event}</li>
        {/each}
      </ul>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class={type.title}>{automation_manifest_title()}</h2>
      <p class="text-muted-foreground">{automation_manifest_body()}</p>
      <CodeBlock code={manifest} />
      <p class={type.small}>{automation_manifest_note()}</p>
    </section>
  </div>
</SitePage>
