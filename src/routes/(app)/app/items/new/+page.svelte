<script lang="ts">
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_creating } from "#lib/paraglide/messages/common_creating.js";
  import { common_description } from "#lib/paraglide/messages/common_description.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { items_create } from "#lib/paraglide/messages/items_create.js";
  import { items_create_description } from "#lib/paraglide/messages/items_create_description.js";
  import { items_create_failed } from "#lib/paraglide/messages/items_create_failed.js";
  import { items_description_placeholder } from "#lib/paraglide/messages/items_description_placeholder.js";
  import { items_name_placeholder } from "#lib/paraglide/messages/items_name_placeholder.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import { createForm } from "@tanstack/svelte-form";

  import { goto } from "$app/navigation";
  import TanstackField from "#lib/app/tanstack-field.svelte";
  import { extractFormError } from "#lib/form-utils.ts";
  import { createItemSchema } from "#lib/domains/items/contract.ts";
  import { errorText, request } from "#src/routes/(app)/errors.ts";

  const form = createForm(() => ({
    defaultValues: { description: "", name: "" },
    onSubmit: async ({ value }: { value: { description: string; name: string } }) => {
      try {
        await request("/api/items", items_create_failed(), "POST", {
          description: value.description.trim() || undefined,
          name: value.name,
        });
        await goto(localizeHref("/app/items"));
        return null;
      } catch (error) {
        return { form: errorText(error, items_create_failed()) };
      }
    },
    validators: { onSubmit: createItemSchema as never },
  }));
</script>

<AppPage width="narrow">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={items_create()} description={items_create_description()} />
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
            <Button type="submit" disabled={isSubmitting}>{isSubmitting ? common_creating() : items_create()}</Button>
            <Button href={localizeHref("/app/items")} variant="outline">{common_cancel()}</Button>
          </div>
        {/snippet}
      </form.Subscribe>
    </form>
  </div>
</AppPage>
