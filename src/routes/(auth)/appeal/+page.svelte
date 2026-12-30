<script lang="ts">
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createForm } from "@tanstack/svelte-form";
  import { z } from "zod/v4";

  import { page } from "$app/state";
  import TanstackField from "#lib/app/tanstack-field.svelte";
  import AuthFrame from "#lib/domains/auth/auth-frame.svelte";
  import { refusalText } from "#lib/refusal-text.ts";
  import { auth_appeal_description } from "#lib/paraglide/messages/auth_appeal_description.js";
  import { auth_appeal_failed } from "#lib/paraglide/messages/auth_appeal_failed.js";
  import { auth_appeal_message_label } from "#lib/paraglide/messages/auth_appeal_message_label.js";
  import { auth_appeal_message_placeholder } from "#lib/paraglide/messages/auth_appeal_message_placeholder.js";
  import { auth_appeal_name_label } from "#lib/paraglide/messages/auth_appeal_name_label.js";
  import { auth_appeal_name_placeholder } from "#lib/paraglide/messages/auth_appeal_name_placeholder.js";
  import { auth_appeal_sent_title } from "#lib/paraglide/messages/auth_appeal_sent_title.js";
  import { auth_appeal_submitting } from "#lib/paraglide/messages/auth_appeal_submitting.js";
  import { auth_appeal_success } from "#lib/paraglide/messages/auth_appeal_success.js";
  import { auth_appeal_title } from "#lib/paraglide/messages/auth_appeal_title.js";
  import { auth_back_to_login } from "#lib/paraglide/messages/auth_back_to_login.js";
  import { auth_email_label } from "#lib/paraglide/messages/auth_email_label.js";
  import { brandkit_auth_email_placeholder } from "#lib/paraglide/messages/brandkit_auth_email_placeholder.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { email } from "#lib/validators/common.ts";

  const MESSAGE_LIMIT = 2000;

  const appealSchema = z.object({
    email,
    message: z.string().min(10, "Message must be at least 10 characters").max(MESSAGE_LIMIT),
    name: z.string().min(1, "Name is required").max(100),
  });

  type AppealInput = z.infer<typeof appealSchema>;

  let submitted = $state(false);
  let failure = $state("");

  const initialEmail = $derived(page.url.searchParams.get("email") ?? "");

  const form = createForm(() => ({
    defaultValues: {
      email: initialEmail,
      message: "",
      name: "",
    },
    onSubmit: async ({ value }: { value: AppealInput }) => {
      failure = "";
      try {
        const response = await fetch("/api/appeal", {
          body: JSON.stringify({ email: value.email, name: value.name, message: value.message }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        if (!response.ok) {
          const data = (await response.json()) as { error?: { message?: string } };
          failure = refusalText({ message: data.error?.message, status: response.status }, auth_appeal_failed());
          return;
        }
        submitted = true;
      } catch {
        failure = auth_appeal_failed();
      }
    },
    validators: {
      onSubmit: appealSchema,
    },
  }));

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    form.handleSubmit();
  }
</script>

<AuthFrame title={auth_appeal_title()} description={auth_appeal_description()}>
  {#if submitted}
    <StatusPanel as="h2" tone="success" title={auth_appeal_sent_title()} lede={auth_appeal_success()}>
      {#snippet actions()}
        <Button href={localizeHref("/login")}>{auth_back_to_login()}</Button>
      {/snippet}
    </StatusPanel>
  {:else}
    <form method="post" novalidate class="flex flex-col gap-3" onsubmit={handleSubmit}>
      <form.Field name="name">
        {#snippet children(field)}
          <TanstackField
            field={field as never}
            label={auth_appeal_name_label()}
            placeholder={auth_appeal_name_placeholder()}
            autocomplete="name"
          />
        {/snippet}
      </form.Field>

      <form.Field name="email">
        {#snippet children(field)}
          <TanstackField
            field={field as never}
            label={auth_email_label()}
            type="email"
            placeholder={brandkit_auth_email_placeholder()}
            autocomplete="email"
          />
        {/snippet}
      </form.Field>

      <form.Field name="message">
        {#snippet children(field)}
          <TanstackField
            field={field as never}
            label={auth_appeal_message_label()}
            type="textarea"
            rows={4}
            maxlength={MESSAGE_LIMIT}
            placeholder={auth_appeal_message_placeholder()}
          />
        {/snippet}
      </form.Field>

      {#if failure}
        <Notice tone="destructive" title={failure} />
      {/if}

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {#snippet children(isSubmitting)}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? auth_appeal_submitting() : auth_appeal_title()}
          </Button>
        {/snippet}
      </form.Subscribe>
    </form>

    <Button variant="link" href={localizeHref("/login")}>{auth_back_to_login()}</Button>
  {/if}
</AuthFrame>
