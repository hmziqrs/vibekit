<script lang="ts">
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_description } from "#lib/paraglide/messages/common_description.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { common_save_changes } from "#lib/paraglide/messages/common_save_changes.js";
  import { common_saving } from "#lib/paraglide/messages/common_saving.js";
  import { common_status } from "#lib/paraglide/messages/common_status.js";
  import { items_back } from "#lib/paraglide/messages/items_back.js";
  import { items_description_placeholder } from "#lib/paraglide/messages/items_description_placeholder.js";
  import { items_edit_description } from "#lib/paraglide/messages/items_edit_description.js";
  import { items_edit_title } from "#lib/paraglide/messages/items_edit_title.js";
  import { items_load_one_failed } from "#lib/paraglide/messages/items_load_one_failed.js";
  import { items_name_placeholder } from "#lib/paraglide/messages/items_name_placeholder.js";
  import { items_update_failed } from "#lib/paraglide/messages/items_update_failed.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";

  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import TanstackField from "#lib/app/tanstack-field.svelte";
  import { extractFormError } from "#lib/form-utils.ts";
  import type { ItemData } from "#lib/types.ts";
  import { updateItemSchema } from "#lib/domains/items/contract.ts";
  import { errorText, request } from "#src/routes/(app)/errors.ts";
  import { statusLabel, statusTone } from "#src/routes/(app)/labels.ts";

  const itemId = $derived(page.params["id"] ?? "");
  const queryClient = useQueryClient();

  const itemQuery = createQuery(() => ({
    queryFn: async () => (await request<{ item: ItemData }>(`/api/items/${itemId}`, items_load_one_failed())).item,
    queryKey: ["item", itemId],
  }));

  let lastItemId = $state("");

  const form = createForm(() => ({
    defaultValues: {
      description: itemQuery.data?.description ?? "",
      name: itemQuery.data?.name ?? "",
    },
    onSubmit: async ({ value }: { value: { description: string; name: string } }) => {
      try {
        await request(`/api/items/${itemId}`, items_update_failed(), "PATCH", value);
        await queryClient.invalidateQueries({ queryKey: ["items"] });
        await goto(localizeHref("/app/items"));
        return null;
      } catch (error) {
        return { form: errorText(error, items_update_failed()) };
      }
    },
    validators: { onSubmit: updateItemSchema as never },
  }));

  $effect(() => {
    const item = itemQuery.data;
    if (item && itemId !== lastItemId) {
      lastItemId = itemId;
      form.setFieldValue("name", item.name);
      form.setFieldValue("description", item.description || "");
    }
  });
</script>

<AppPage width="narrow">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={items_edit_title()} description={items_edit_description()} />
    {#if itemQuery.isPending}
      <Skeleton shape="details" />
    {:else if itemQuery.error}
      <ErrorState size="compact" title={itemQuery.error.message}>
        {#snippet actions()}
          <Button href={localizeHref("/app/items")} variant="outline">{items_back()}</Button>
        {/snippet}
      </ErrorState>
    {:else}
    <form onsubmit={form.handleSubmit} novalidate class="flex flex-col gap-4">
      <form.Field name="name">
        {#snippet children(field)}
          <TanstackField field={field as never} label={common_name()} placeholder={items_name_placeholder()} />
        {/snippet}
      </form.Field>
      <form.Field name="description">
        {#snippet children(field)}
          <TanstackField
            field={field as never}
            label={common_description()}
            type="textarea"
            rows={4}
            placeholder={items_description_placeholder()}
          />
        {/snippet}
      </form.Field>
      {#if itemQuery.data}
        <div class="flex items-center gap-3">
          <p class="text-sm font-medium">{common_status()}</p>
          <Tag tone={statusTone(itemQuery.data.status)}>{statusLabel(itemQuery.data.status)}</Tag>
        </div>
      {/if}
      <form.Subscribe selector={(state) => extractFormError(state.errorMap?.onSubmit)}>
        {#snippet children(message)}
          {#if message}
            <Notice tone="destructive" title={message} />
          {/if}
        {/snippet}
      </form.Subscribe>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {#snippet children(isSubmitting)}
          <div class="flex gap-3">
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? common_saving() : common_save_changes()}</Button>
            <Button href={localizeHref("/app/items")} variant="outline">{common_cancel()}</Button>
          </div>
        {/snippet}
      </form.Subscribe>
    </form>
    {/if}
  </div>
</AppPage>
