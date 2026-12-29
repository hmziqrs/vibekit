<script lang="ts">
  import RichBlocks from "@hmziqrs/brand-svelte/blocks/content/rich-blocks.svelte";
  import RichText from "@hmziqrs/brand-svelte/blocks/content/rich-text.svelte";
  import SitePage from "@hmziqrs/brand-svelte/blocks/site/site-page.svelte";
  import CodeBlock from "@hmziqrs/brand-svelte/components/code-block.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import { Button, buttonVariants } from "@hmziqrs/brand-svelte/ui/button";
  import { Card, CardContent, CardHeader, CardTitle } from "@hmziqrs/brand-svelte/ui/card";
  import { type } from "@hmziqrs/brand-core/recipes";

  import SmartLink from "#lib/app/smart-link.svelte";
  import { docs_apikeys_body } from "#lib/paraglide/messages/docs_apikeys_body.js";
  import { docs_apikeys_create } from "#lib/paraglide/messages/docs_apikeys_create.js";
  import { docs_apikeys_title } from "#lib/paraglide/messages/docs_apikeys_title.js";
  import { docs_apikeys_use } from "#lib/paraglide/messages/docs_apikeys_use.js";
  import { docs_auth_body } from "#lib/paraglide/messages/docs_auth_body.js";
  import { docs_auth_title } from "#lib/paraglide/messages/docs_auth_title.js";
  import { docs_base_url_title } from "#lib/paraglide/messages/docs_base_url_title.js";
  import { docs_errors_title } from "#lib/paraglide/messages/docs_errors_title.js";
  import { docs_explore_body } from "#lib/paraglide/messages/docs_explore_body.js";
  import { docs_explore_open } from "#lib/paraglide/messages/docs_explore_open.js";
  import { docs_explore_title } from "#lib/paraglide/messages/docs_explore_title.js";
  import { docs_get_key } from "#lib/paraglide/messages/docs_get_key.js";
  import { docs_key_body } from "#lib/paraglide/messages/docs_key_body.js";
  import { docs_key_link } from "#lib/paraglide/messages/docs_key_link.js";
  import { docs_key_prefix } from "#lib/paraglide/messages/docs_key_prefix.js";
  import { docs_key_title } from "#lib/paraglide/messages/docs_key_title.js";
  import { docs_lede } from "#lib/paraglide/messages/docs_lede.js";
  import { docs_limits_key } from "#lib/paraglide/messages/docs_limits_key.js";
  import { docs_limits_title } from "#lib/paraglide/messages/docs_limits_title.js";
  import { docs_limits_value } from "#lib/paraglide/messages/docs_limits_value.js";
  import { docs_limits_webhook } from "#lib/paraglide/messages/docs_limits_webhook.js";
  import { docs_management_expiry } from "#lib/paraglide/messages/docs_management_expiry.js";
  import { docs_management_prefix } from "#lib/paraglide/messages/docs_management_prefix.js";
  import { docs_management_revoke } from "#lib/paraglide/messages/docs_management_revoke.js";
  import { docs_management_rotate } from "#lib/paraglide/messages/docs_management_rotate.js";
  import { docs_management_title } from "#lib/paraglide/messages/docs_management_title.js";
  import { docs_management_usage } from "#lib/paraglide/messages/docs_management_usage.js";
  import { docs_quickstart_body } from "#lib/paraglide/messages/docs_quickstart_body.js";
  import { docs_quickstart_title } from "#lib/paraglide/messages/docs_quickstart_title.js";
  import { docs_reference } from "#lib/paraglide/messages/docs_reference.js";
  import { docs_reference_body } from "#lib/paraglide/messages/docs_reference_body.js";
  import { docs_reference_failed } from "#lib/paraglide/messages/docs_reference_failed.js";
  import { docs_reference_noscript } from "#lib/paraglide/messages/docs_reference_noscript.js";
  import { docs_reference_spec } from "#lib/paraglide/messages/docs_reference_spec.js";
  import { docs_reference_title } from "#lib/paraglide/messages/docs_reference_title.js";
  import { docs_request_body } from "#lib/paraglide/messages/docs_request_body.js";
  import { docs_request_title } from "#lib/paraglide/messages/docs_request_title.js";
  import { docs_response_body } from "#lib/paraglide/messages/docs_response_body.js";
  import { docs_response_title } from "#lib/paraglide/messages/docs_response_title.js";
  import { docs_scope_admin } from "#lib/paraglide/messages/docs_scope_admin.js";
  import { docs_scope_delete_items } from "#lib/paraglide/messages/docs_scope_delete_items.js";
  import { docs_scope_read_billing } from "#lib/paraglide/messages/docs_scope_read_billing.js";
  import { docs_scope_read_blog } from "#lib/paraglide/messages/docs_scope_read_blog.js";
  import { docs_scope_read_items } from "#lib/paraglide/messages/docs_scope_read_items.js";
  import { docs_scope_read_orgs } from "#lib/paraglide/messages/docs_scope_read_orgs.js";
  import { docs_scope_read_teams } from "#lib/paraglide/messages/docs_scope_read_teams.js";
  import { docs_scope_write_billing } from "#lib/paraglide/messages/docs_scope_write_billing.js";
  import { docs_scope_write_blog } from "#lib/paraglide/messages/docs_scope_write_blog.js";
  import { docs_scope_write_items } from "#lib/paraglide/messages/docs_scope_write_items.js";
  import { docs_scope_write_orgs } from "#lib/paraglide/messages/docs_scope_write_orgs.js";
  import { docs_scope_write_teams } from "#lib/paraglide/messages/docs_scope_write_teams.js";
  import { docs_scopes_title } from "#lib/paraglide/messages/docs_scopes_title.js";
  import { docs_session_body } from "#lib/paraglide/messages/docs_session_body.js";
  import { docs_session_note } from "#lib/paraglide/messages/docs_session_note.js";
  import { docs_session_title } from "#lib/paraglide/messages/docs_session_title.js";
  import { docs_tab_auth } from "#lib/paraglide/messages/docs_tab_auth.js";
  import { docs_tab_overview } from "#lib/paraglide/messages/docs_tab_overview.js";
  import { docs_tab_reference } from "#lib/paraglide/messages/docs_tab_reference.js";
  import { docs_tabs_label } from "#lib/paraglide/messages/docs_tabs_label.js";
  import { docs_title } from "#lib/paraglide/messages/docs_title.js";
  import { docs_webhook_body } from "#lib/paraglide/messages/docs_webhook_body.js";
  import { docs_webhook_headers } from "#lib/paraglide/messages/docs_webhook_headers.js";
  import { docs_webhook_title } from "#lib/paraglide/messages/docs_webhook_title.js";
  import { docs_webhook_verify } from "#lib/paraglide/messages/docs_webhook_verify.js";
  import { docs_webhook_verify_body } from "#lib/paraglide/messages/docs_webhook_verify_body.js";
  import site from "#lib/site.ts";
  import { API_KEY_SCOPES, type ApiKeyScope } from "#lib/validators/api-key.ts";

  const SIGNED_CONTENT = 'HMAC-SHA256(secret, timestamp + "." + body)';
  const api = `${site.url}/api`;

  let activeTab = $state("overview");
  const tabs = [
    { value: "overview", label: docs_tab_overview() },
    { value: "authentication", label: docs_tab_auth() },
    { value: "reference", label: docs_tab_reference() },
  ];

  const examples = [
    {
      label: "curl",
      lang: "bash" as const,
      code: `curl -X GET ${api}/items \\
  -H "Authorization: Bearer vk_live_your_api_key" \\
  -H "Content-Type: application/json"`,
    },
    {
      label: "javascript",
      lang: "typescript" as const,
      code: `const response = await fetch('${api}/items', {
  headers: {
    'Authorization': 'Bearer vk_live_your_api_key',
    'Content-Type': 'application/json',
  },
})

const items = await response.json()`,
    },
    {
      label: "python",
      lang: "python" as const,
      code: `import requests

response = requests.get(
    '${api}/items',
    headers={
        'Authorization': 'Bearer vk_live_your_api_key',
        'Content-Type': 'application/json',
    },
)

items = response.json()`,
    },
    {
      label: "go",
      lang: "text" as const,
      code: `req, _ := http.NewRequest("GET",
    "${api}/items", nil)
req.Header.Set("Authorization",
    "Bearer vk_live_your_api_key")
req.Header.Set("Content-Type", "application/json")

client := &http.Client{}
resp, _ := client.Do(req)`,
    },
  ];

  const createKey = `curl -X POST ${api}/api-keys \\
  -H 'Content-Type: application/json' \\
  -H 'Cookie: better-auth.session_token=...' \\
  -d '{
    "name": "My Integration",
    "scopes": ["read:items", "write:items"]
  }'`;

  const errorExample = `{
  "error": {
    "code": "not_found",
    "message": "Not found",
    "status": 404
  }
}`;

  const webhookHeaders = `X-Webhook-Signature: sha256=<hex>
X-Webhook-Timestamp: <unix_timestamp_ms>
X-Webhook-ID: <delivery_id>`;

  const scopeText: Record<ApiKeyScope, () => string> = {
    admin: docs_scope_admin,
    "delete:items": docs_scope_delete_items,
    "read:billing": docs_scope_read_billing,
    "read:blog": docs_scope_read_blog,
    "read:items": docs_scope_read_items,
    "read:organizations": docs_scope_read_orgs,
    "read:teams": docs_scope_read_teams,
    "write:billing": docs_scope_write_billing,
    "write:blog": docs_scope_write_blog,
    "write:items": docs_scope_write_items,
    "write:organizations": docs_scope_write_orgs,
    "write:teams": docs_scope_write_teams,
  };

  const SCALAR = {
    src: "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0/dist/browser/standalone.js",
    integrity: "sha384-xe2T/vWpnA8/GyHv6E94/qAF/Ajwj9UzVI2Q5fRon0voFzu5RRIIc+3+XDsFp5zB",
    crossOrigin: "anonymous",
  };

  let scalarLoad: Promise<boolean> | undefined;
  let referenceFailed = $state(false);

  function loadScalar(): Promise<boolean> {
    if (window.Scalar) return Promise.resolve(true);
    return new Promise((resolve) => {
      const script = Object.assign(document.createElement("script"), SCALAR);
      script.addEventListener("load", () => resolve(true));
      script.addEventListener("error", () => resolve(false));
      document.head.append(script);
    });
  }

  async function showReference(container: HTMLElement) {
    scalarLoad ??= loadScalar();
    referenceFailed = !(await scalarLoad);
    if (referenceFailed) scalarLoad = undefined;
    if (!container.isConnected) return;
    window.Scalar?.createApiReference(container, {
      hideDownloadButton: false,
      hideModels: false,
      layout: "modern",
      searchHotKey: "k",
      spec: { url: "/openapi.yaml" },
      theme: "dark",
    });
  }
</script>

<SitePage title={docs_title()}>
  <div class="flex flex-col gap-8">
    <p class={[type.lede, "max-w-2xl"]}>{docs_lede()}</p>
    <div class="flex flex-wrap gap-3">
      <SmartLink href="/app/settings/api-keys" class={buttonVariants()}>{docs_get_key()}</SmartLink>
      <Button variant="outline" onclick={() => (activeTab = "reference")}>{docs_reference()}</Button>
    </div>

    <TabStrip label={docs_tabs_label()} items={tabs} value={activeTab} onvaluechange={(value) => (activeTab = value)}>
      {#snippet panel(item)}
        {#if item.value === "overview"}
          <div class="grid gap-12 lg:grid-cols-3">
            <div class="flex min-w-0 flex-col gap-8 lg:col-span-2">
              <div class="flex flex-col gap-2">
                <h2 class={type.title}>{docs_quickstart_title()}</h2>
                <p class="text-muted-foreground">{docs_quickstart_body()}</p>
              </div>
              <div class="flex flex-col gap-3">
                <h3 class={type.section}>{docs_key_title()}</h3>
                <p class="text-sm text-muted-foreground">{docs_key_body()}</p>
                <SmartLink href="/app/settings/api-keys" class={buttonVariants({ variant: "link", class: "self-start px-0" })}>
                  {docs_key_link()}
                </SmartLink>
                <CodeBlock code="vk_live_••••••••" label={docs_key_prefix()} copy={false} />
              </div>
              <div class="flex flex-col gap-3">
                <h3 class={type.section}>{docs_request_title()}</h3>
                <p class="text-sm text-muted-foreground">{docs_request_body()}</p>
                <CodeBlock files={examples} />
              </div>
              <div class="flex flex-col gap-3">
                <h3 class={type.section}>{docs_explore_title()}</h3>
                <p class="text-sm text-muted-foreground">{docs_explore_body()}</p>
                <Button variant="link" class="self-start px-0" onclick={() => (activeTab = "reference")}>
                  {docs_explore_open()}
                </Button>
              </div>
            </div>

            <div class="flex min-w-0 flex-col gap-6">
              <Card>
                <CardHeader><CardTitle><h3>{docs_base_url_title()}</h3></CardTitle></CardHeader>
                <CardContent><CodeBlock code={api} /></CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle><h3>{docs_response_title()}</h3></CardTitle></CardHeader>
                <CardContent class="flex flex-col gap-3">
                  <p class="text-sm text-muted-foreground">{docs_response_body()}</p>
                  <CodeBlock code="Content-Type: application/json" />
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle><h3>{docs_limits_title()}</h3></CardTitle></CardHeader>
                <CardContent>
                  <dl class="flex flex-col gap-2 text-sm">
                    <div class="flex justify-between gap-4">
                      <dt class="text-muted-foreground">{docs_limits_key()}</dt>
                      <dd>{docs_limits_value()}</dd>
                    </div>
                    <div class="flex justify-between gap-4">
                      <dt class="text-muted-foreground">{docs_limits_webhook()}</dt>
                      <dd>{docs_limits_value()}</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle><h3>{docs_errors_title()}</h3></CardTitle></CardHeader>
                <CardContent><CodeBlock code={errorExample} lang="json" /></CardContent>
              </Card>
            </div>
          </div>
        {:else if item.value === "authentication"}
          <div class="flex max-w-3xl flex-col gap-6">
            <div class="flex flex-col gap-2">
              <h2 class={type.title}>{docs_auth_title()}</h2>
              <p class="text-muted-foreground">{docs_auth_body()}</p>
            </div>

            <Card>
              <CardHeader><CardTitle><h3>{docs_session_title()}</h3></CardTitle></CardHeader>
              <CardContent class="flex flex-col gap-4">
                <p class="text-sm text-muted-foreground">{docs_session_body()}</p>
                <CodeBlock code="Cookie: better-auth.session_token=..." />
                <p class={type.small}>{docs_session_note()}</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle><h3>{docs_apikeys_title()}</h3></CardTitle></CardHeader>
              <CardContent class="flex flex-col gap-4">
                <p class="text-sm text-muted-foreground">{docs_apikeys_body()}</p>
                <h4 class="text-sm font-semibold">{docs_apikeys_create()}</h4>
                <CodeBlock code={createKey} lang="bash" />
                <h4 class="text-sm font-semibold">{docs_apikeys_use()}</h4>
                <CodeBlock code="Authorization: Bearer vk_live_abc123..." />
                <h4 class="text-sm font-semibold">{docs_scopes_title()}</h4>
                <ul class="grid gap-2 text-sm sm:grid-cols-2">
                  {#each API_KEY_SCOPES as scope (scope)}
                    <li class="flex flex-wrap items-baseline gap-2">
                      <code class="font-mono text-xs text-brand-ink" dir="ltr">{scope}</code>
                      <span class="text-muted-foreground">{scopeText[scope]()}</span>
                    </li>
                  {/each}
                </ul>
                <h4 class="text-sm font-semibold">{docs_management_title()}</h4>
                <ul class="flex flex-col gap-1 text-sm text-muted-foreground">
                  <li><RichText text={docs_management_prefix()} /></li>
                  <li>{docs_management_rotate()}</li>
                  <li>{docs_management_expiry()}</li>
                  <li>{docs_management_revoke()}</li>
                  <li>{docs_management_usage()}</li>
                </ul>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle><h3>{docs_webhook_title()}</h3></CardTitle></CardHeader>
              <CardContent class="flex flex-col gap-4">
                <p class="text-sm text-muted-foreground">{docs_webhook_body()}</p>
                <h4 class="text-sm font-semibold">{docs_webhook_headers()}</h4>
                <CodeBlock code={webhookHeaders} />
                <h4 class="text-sm font-semibold">{docs_webhook_verify()}</h4>
                <RichBlocks blocks={[["p", docs_webhook_verify_body({ formula: SIGNED_CONTENT })]]} />
              </CardContent>
            </Card>
          </div>
        {:else}
          <div class="flex flex-col gap-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
              <div class="flex flex-col gap-2">
                <h2 class={type.title}>{docs_reference_title()}</h2>
                <p class="text-muted-foreground">{docs_reference_body()}</p>
              </div>
              <Button href="/openapi.yaml" target="_blank" rel="noopener" variant="outline">{docs_reference_spec()}</Button>
            </div>
            {#if activeTab === "reference"}
              <div id="scalar-container" {@attach (container) => void showReference(container)}></div>
              <div role="status">
                {#if referenceFailed}<RichBlocks blocks={[["p", docs_reference_failed()]]} />{/if}
              </div>
            {/if}
            <noscript><RichBlocks blocks={[["p", docs_reference_noscript()]]} /></noscript>
          </div>
        {/if}
      {/snippet}
    </TabStrip>
  </div>
</SitePage>
