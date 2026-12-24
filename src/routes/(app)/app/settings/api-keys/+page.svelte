<script lang="ts">
  import { api_keys_action_failed } from "#lib/paraglide/messages/api_keys_action_failed.js";
  import { api_keys_create } from "#lib/paraglide/messages/api_keys_create.js";
  import { api_keys_create_failed } from "#lib/paraglide/messages/api_keys_create_failed.js";
  import { api_keys_create_title } from "#lib/paraglide/messages/api_keys_create_title.js";
  import { api_keys_delete_body } from "#lib/paraglide/messages/api_keys_delete_body.js";
  import { api_keys_delete_title } from "#lib/paraglide/messages/api_keys_delete_title.js";
  import { api_keys_description } from "#lib/paraglide/messages/api_keys_description.js";
  import { api_keys_empty } from "#lib/paraglide/messages/api_keys_empty.js";
  import { api_keys_last_used } from "#lib/paraglide/messages/api_keys_last_used.js";
  import { api_keys_load_failed } from "#lib/paraglide/messages/api_keys_load_failed.js";
  import { api_keys_name_placeholder } from "#lib/paraglide/messages/api_keys_name_placeholder.js";
  import { api_keys_new_hint } from "#lib/paraglide/messages/api_keys_new_hint.js";
  import { api_keys_new_title } from "#lib/paraglide/messages/api_keys_new_title.js";
  import { api_keys_per_minute } from "#lib/paraglide/messages/api_keys_per_minute.js";
  import { api_keys_rate_limit_label } from "#lib/paraglide/messages/api_keys_rate_limit_label.js";
  import { api_keys_rate_limit_placeholder } from "#lib/paraglide/messages/api_keys_rate_limit_placeholder.js";
  import { api_keys_requests } from "#lib/paraglide/messages/api_keys_requests.js";
  import { api_keys_revoke_body } from "#lib/paraglide/messages/api_keys_revoke_body.js";
  import { api_keys_revoke_title } from "#lib/paraglide/messages/api_keys_revoke_title.js";
  import { api_keys_revoked } from "#lib/paraglide/messages/api_keys_revoked.js";
  import { api_keys_rotate } from "#lib/paraglide/messages/api_keys_rotate.js";
  import { api_keys_rotate_body } from "#lib/paraglide/messages/api_keys_rotate_body.js";
  import { api_keys_rotate_title } from "#lib/paraglide/messages/api_keys_rotate_title.js";
  import { api_keys_scope_admin } from "#lib/paraglide/messages/api_keys_scope_admin.js";
  import { api_keys_scope_delete_items } from "#lib/paraglide/messages/api_keys_scope_delete_items.js";
  import { api_keys_scope_read_billing } from "#lib/paraglide/messages/api_keys_scope_read_billing.js";
  import { api_keys_scope_read_blog } from "#lib/paraglide/messages/api_keys_scope_read_blog.js";
  import { api_keys_scope_read_items } from "#lib/paraglide/messages/api_keys_scope_read_items.js";
  import { api_keys_scope_read_orgs } from "#lib/paraglide/messages/api_keys_scope_read_orgs.js";
  import { api_keys_scope_read_teams } from "#lib/paraglide/messages/api_keys_scope_read_teams.js";
  import { api_keys_scope_write_billing } from "#lib/paraglide/messages/api_keys_scope_write_billing.js";
  import { api_keys_scope_write_blog } from "#lib/paraglide/messages/api_keys_scope_write_blog.js";
  import { api_keys_scope_write_items } from "#lib/paraglide/messages/api_keys_scope_write_items.js";
  import { api_keys_scope_write_orgs } from "#lib/paraglide/messages/api_keys_scope_write_orgs.js";
  import { api_keys_scope_write_teams } from "#lib/paraglide/messages/api_keys_scope_write_teams.js";
  import { api_keys_scopes } from "#lib/paraglide/messages/api_keys_scopes.js";
  import { api_keys_usage } from "#lib/paraglide/messages/api_keys_usage.js";
  import { common_actions } from "#lib/paraglide/messages/common_actions.js";
  import { common_copy } from "#lib/paraglide/messages/common_copy.js";
  import { common_created_on } from "#lib/paraglide/messages/common_created_on.js";
  import { common_creating } from "#lib/paraglide/messages/common_creating.js";
  import { common_delete } from "#lib/paraglide/messages/common_delete.js";
  import { common_dismiss } from "#lib/paraglide/messages/common_dismiss.js";
  import { common_expires_on } from "#lib/paraglide/messages/common_expires_on.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { common_never } from "#lib/paraglide/messages/common_never.js";
  import { common_revoke } from "#lib/paraglide/messages/common_revoke.js";
  import { nav_app_api_keys } from "#lib/paraglide/messages/nav_app_api_keys.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";
  import { Checkbox } from "@hmziqrs/brand-svelte/ui/checkbox";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { createApiKeySchema } from "#lib/validators/api-key.ts";
  import { attempt, errorText, request } from "#src/routes/(app)/errors.ts";

  interface ApiKey {
    createdAt: string;
    expiresAt: string | null;
    id: string;
    keyPrefix: string;
    lastUsedAt: string | null;
    name: string;
    rateLimit: number | null;
    requestCount: number;
    revokedAt: string | null;
    scopes: string[];
  }

  type KeyAction = "rotate" | "revoke" | "delete";

  const scopes = $derived([
    { label: api_keys_scope_read_items(), value: "read:items" },
    { label: api_keys_scope_write_items(), value: "write:items" },
    { label: api_keys_scope_delete_items(), value: "delete:items" },
    { label: api_keys_scope_read_billing(), value: "read:billing" },
    { label: api_keys_scope_write_billing(), value: "write:billing" },
    { label: api_keys_scope_read_orgs(), value: "read:organizations" },
    { label: api_keys_scope_write_orgs(), value: "write:organizations" },
    { label: api_keys_scope_read_teams(), value: "read:teams" },
    { label: api_keys_scope_write_teams(), value: "write:teams" },
    { label: api_keys_scope_read_blog(), value: "read:blog" },
    { label: api_keys_scope_write_blog(), value: "write:blog" },
    { label: api_keys_scope_admin(), value: "admin" },
  ]);

  let creating = $state(false);
  let name = $state("");
  let selectedScopes = $state<string[]>(["read:items"]);
  let rateLimit = $state("");
  let newKey = $state<string | null>(null);
  let error = $state("");
  let confirmOpen = $state(false);
  let pending = $state<{ action: KeyAction; key: ApiKey } | null>(null);

  const queryClient = useQueryClient();

  const keysQuery = createQuery(() => ({
    queryFn: async () => (await request<{ keys: ApiKey[] }>("/api/api-keys", api_keys_load_failed())).keys,
    queryKey: ["api-keys"],
  }));

  const confirmText = $derived.by(() => {
    if (pending?.action === "rotate") return { title: api_keys_rotate_title(), label: api_keys_rotate(), body: api_keys_rotate_body() };
    if (pending?.action === "revoke") return { title: api_keys_revoke_title(), label: common_revoke(), body: api_keys_revoke_body() };
    return { title: api_keys_delete_title(), label: common_delete(), body: api_keys_delete_body() };
  });

  async function handleCreate(event: SubmitEvent) {
    event.preventDefault();
    error = "";
    const limit = Number(rateLimit);
    const parsed = createApiKeySchema.safeParse({
      name: name.trim(),
      scopes: selectedScopes,
      ...(limit > 0 ? { rateLimit: limit } : undefined),
    });
    if (!parsed.success) {
      error = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    creating = true;
    try {
      const data = await request<{ key: string }>("/api/api-keys", api_keys_create_failed(), "POST", parsed.data);
      newKey = data.key;
      name = "";
      selectedScopes = ["read:items"];
      rateLimit = "";
      await queryClient.invalidateQueries({ queryKey: ["api-keys"] });
    } catch (caught) {
      error = errorText(caught, api_keys_create_failed());
    } finally {
      creating = false;
    }
  }

  function ask(action: KeyAction, key: ApiKey) {
    pending = { action, key };
    confirmOpen = true;
  }

  function runPending() {
    return attempt(async () => {
      if (!pending) return;
      const { action, key } = pending;
      if (action === "delete") {
        await request(`/api/api-keys/${key.id}`, api_keys_action_failed(), "DELETE");
      } else {
        const data = await request<{ key?: string }>(`/api/api-keys/${key.id}/${action}`, api_keys_action_failed(), "POST");
        if (data.key) newKey = data.key;
      }
      await queryClient.invalidateQueries({ queryKey: ["api-keys"] });
    }, api_keys_action_failed());
  }

  function toggleScope(scope: string) {
    selectedScopes = selectedScopes.includes(scope)
      ? selectedScopes.filter((s) => s !== scope)
      : [...selectedScopes, scope];
  }

  function dateOrNever(date: string | null): string {
    return date ? formatDate(date) : common_never();
  }
</script>

<ConfirmAction
  bind:open={confirmOpen}
  title={confirmText.title}
  description={confirmText.body}
  confirmLabel={confirmText.label}
  onConfirm={runPending}
/>

<AppPage>
  <div class="flex flex-col gap-6">
    <AppPageHeader title={nav_app_api_keys()} description={api_keys_description()} />

    {#if error}
      <Notice tone="destructive" title={error} />
    {/if}

    {#if newKey}
      <Notice tone="success" title={api_keys_new_title()}>
        <p class="text-sm">{api_keys_new_hint()}</p>
        <code class="mt-2 block break-all" dir="ltr">{newKey}</code>
        {#snippet actions()}
          <Button size="sm" onclick={() => navigator.clipboard.writeText(newKey ?? "")}>{common_copy()}</Button>
          <Button size="sm" variant="ghost" onclick={() => (newKey = null)}>{common_dismiss()}</Button>
        {/snippet}
      </Notice>
    {/if}

    <SettingsSection title={api_keys_create_title()}>
      <div class="p-4">
        <form onsubmit={handleCreate} class="flex flex-col gap-4">
          <FieldRow for="api-key-name" label={common_name()}>
            {#snippet control()}
              <Input id="api-key-name" bind:value={name} placeholder={api_keys_name_placeholder()} />
            {/snippet}
          </FieldRow>
          <fieldset class="flex flex-col gap-2">
            <legend class="text-sm font-medium">{api_keys_scopes()}</legend>
            <div class="mt-2 grid gap-2 sm:grid-cols-2">
              {#each scopes as scope (scope.value)}
                <label class="flex items-center gap-2 text-sm">
                  <Checkbox checked={selectedScopes.includes(scope.value)} onCheckedChange={() => toggleScope(scope.value)} />
                  {scope.label}
                </label>
              {/each}
            </div>
          </fieldset>
          <FieldRow for="api-key-rate-limit" label={api_keys_rate_limit_label()}>
            {#snippet control()}
              <Input id="api-key-rate-limit" type="number" bind:value={rateLimit} placeholder={api_keys_rate_limit_placeholder()} />
            {/snippet}
          </FieldRow>
          <div>
            <Button type="submit" disabled={creating || !name.trim() || selectedScopes.length === 0}>
              {creating ? common_creating() : api_keys_create()}
            </Button>
          </div>
        </form>
      </div>
    </SettingsSection>

    {#if keysQuery.isPending}
      <Skeleton shape="table-rows" rows={3} />
    {:else if keysQuery.error}
      <ErrorState size="compact" title={api_keys_load_failed()} retry onRetry={() => void keysQuery.refetch()} />
    {:else if keysQuery.data && keysQuery.data.length > 0}
      <AppTableFrame>
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>{common_name()}</Table.Head>
              <Table.Head>{api_keys_scopes()}</Table.Head>
              <Table.Head>{api_keys_usage()}</Table.Head>
              <Table.Head class="text-end">{common_actions()}</Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {#each keysQuery.data as key (key.id)}
              <Table.Row>
                <Table.Cell>
                  <span class="block font-medium">{key.name}</span>
                  <code class="text-xs" dir="ltr">{key.keyPrefix}…</code>
                  {#if key.revokedAt}
                    <Tag tone="destructive">{api_keys_revoked()}</Tag>
                  {/if}
                </Table.Cell>
                <Table.Cell>
                  <span class="flex flex-wrap gap-1">
                    {#each key.scopes as scope (scope)}
                      <Tag><bdi dir="ltr">{scope}</bdi></Tag>
                    {/each}
                  </span>
                </Table.Cell>
                <Table.Cell>
                  <span class="flex flex-col text-xs text-muted-foreground">
                    <span>{common_created_on({ date: dateOrNever(key.createdAt) })}</span>
                    <span>{api_keys_last_used({ date: dateOrNever(key.lastUsedAt) })}</span>
                    <span>{api_keys_requests({ total: key.requestCount })}</span>
                    {#if key.rateLimit}
                      <span>{api_keys_per_minute({ total: key.rateLimit })}</span>
                    {/if}
                    {#if key.expiresAt}
                      <span>{common_expires_on({ date: dateOrNever(key.expiresAt) })}</span>
                    {/if}
                  </span>
                </Table.Cell>
                <Table.Cell class="text-end">
                  {#if !key.revokedAt}
                    <Button size="sm" variant="ghost" onclick={() => ask("rotate", key)}>{api_keys_rotate()}</Button>
                    <Button size="sm" variant="ghost" onclick={() => ask("revoke", key)}>{common_revoke()}</Button>
                  {/if}
                  <Button size="sm" variant="ghost" onclick={() => ask("delete", key)}>{common_delete()}</Button>
                </Table.Cell>
              </Table.Row>
            {/each}
          </Table.Body>
        </Table.Root>
      </AppTableFrame>
    {:else}
      <EmptyState title={api_keys_empty()} />
    {/if}
  </div>
</AppPage>
