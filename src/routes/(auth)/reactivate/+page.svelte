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
  import { auth_back_to_login } from "#lib/paraglide/messages/auth_back_to_login.js";
  import { auth_email_label } from "#lib/paraglide/messages/auth_email_label.js";
  import { auth_password_label } from "#lib/paraglide/messages/auth_password_label.js";
  import { auth_password_placeholder } from "#lib/paraglide/messages/auth_password_placeholder.js";
  import { auth_reactivate_dashboard } from "#lib/paraglide/messages/auth_reactivate_dashboard.js";
  import { auth_reactivate_description } from "#lib/paraglide/messages/auth_reactivate_description.js";
  import { auth_reactivate_failed } from "#lib/paraglide/messages/auth_reactivate_failed.js";
  import { auth_reactivate_note } from "#lib/paraglide/messages/auth_reactivate_note.js";
  import { auth_reactivate_submitting } from "#lib/paraglide/messages/auth_reactivate_submitting.js";
  import { auth_reactivate_success } from "#lib/paraglide/messages/auth_reactivate_success.js";
  import { auth_reactivate_title } from "#lib/paraglide/messages/auth_reactivate_title.js";
  import { auth_generic_error } from "#lib/paraglide/messages/auth_generic_error.js";
  import { brandkit_auth_email_placeholder } from "#lib/paraglide/messages/brandkit_auth_email_placeholder.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { email } from "#lib/validators/common.ts";

  const reactivateSchema = z.object({
    email,
    password: z.string().min(1, "Password is required"),
  });

  type ReactivateInput = z.infer<typeof reactivateSchema>;

  let failure = $state("");
  let reactivated = $state(false);

  const initialEmail = $derived(page.url.searchParams.get("email") ?? "");

  const form = createForm(() => ({
    defaultValues: {
      email: initialEmail,
      password: "",
    },
    onSubmit: async ({ value }: { value: ReactivateInput }) => {
      failure = "";
      try {
        const response = await fetch("/api/account/reactivate", {
          body: JSON.stringify({ email: value.email, password: value.password }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        if (!response.ok) {
          const data = (await response.json()) as { error?: { message?: string } };
          failure = refusalText({ message: data.error?.message, status: response.status }, auth_reactivate_failed());
          return;
        }
        reactivated = true;
      } catch {
        failure = auth_generic_error();
      }
    },
    validators: {
      onSubmit: reactivateSchema,
    },
  }));

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    form.handleSubmit();
  }
</script>

<AuthFrame title={auth_reactivate_title()} description={auth_reactivate_description()}>
  {#if reactivated}
    <StatusPanel as="h2" tone="success" title={auth_reactivate_success()}>
      {#snippet actions()}
        <Button href={localizeHref("/app/dashboard")}>{auth_reactivate_dashboard()}</Button>
      {/snippet}
    </StatusPanel>
  {:else}
    <p class="text-sm text-muted-foreground">{auth_reactivate_note()}</p>

    <form method="post" novalidate class="flex flex-col gap-3" onsubmit={handleSubmit}>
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

      <form.Field name="password">
        {#snippet children(field)}
          <TanstackField
            field={field as never}
            label={auth_password_label()}
            type="password"
            placeholder={auth_password_placeholder()}
            autocomplete="current-password"
          />
        {/snippet}
      </form.Field>

      {#if failure}
        <Notice tone="destructive" title={failure} />
      {/if}

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {#snippet children(isSubmitting)}
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? auth_reactivate_submitting() : auth_reactivate_title()}
          </Button>
        {/snippet}
      </form.Subscribe>
    </form>

    <Button variant="link" href={localizeHref("/login")}>{auth_back_to_login()}</Button>
  {/if}
</AuthFrame>
