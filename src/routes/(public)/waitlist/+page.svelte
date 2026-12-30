<script lang="ts">
  import SitePage from "@hmziqrs/brand-svelte/blocks/site/site-page.svelte";
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import { Alert, AlertDescription } from "@hmziqrs/brand-svelte/ui/alert";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Field, FieldError, FieldLabel } from "@hmziqrs/brand-svelte/ui/field";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { type } from "@hmziqrs/brand-core/recipes";
  
  import { enhance, type SubmitFunction } from "$app/forms";
  import { waitlist_email_label } from "#lib/paraglide/messages/waitlist_email_label.js";
  import { waitlist_button } from "#lib/paraglide/messages/waitlist_button.js";
  import { waitlist_button_loading } from "#lib/paraglide/messages/waitlist_button_loading.js";
  import { waitlist_email_placeholder } from "#lib/paraglide/messages/waitlist_email_placeholder.js";
  import { waitlist_heading } from "#lib/paraglide/messages/waitlist_heading.js";
  import { waitlist_no_spam } from "#lib/paraglide/messages/waitlist_no_spam.js";
  import { waitlist_subheading } from "#lib/paraglide/messages/waitlist_subheading.js";
  import { waitlist_success_message } from "#lib/paraglide/messages/waitlist_success_message.js";
  import { waitlist_success_title } from "#lib/paraglide/messages/waitlist_success_title.js";
  import { waitlistSchema } from "#lib/domains/waitlist/contract.ts";

  const { form } = $props();

  let clientErrors = $state<Record<string, string>>({});
  let submitting = $state(false);
  const serverErrors = $derived<Record<string, string>>(
    Object.fromEntries((form?.errors ?? []).map((error) => [error.field, error.message])),
  );
  const errors = $derived<Record<string, string>>({ ...serverErrors, ...clientErrors });
  const generalError = $derived(errors[""] ?? "");
  const values = $derived<Record<string, string>>(form?.values ?? {});
  const success = $derived(form?.success ?? false);

  const submit: SubmitFunction = ({ cancel, formData }) => {
    clientErrors = {};
    const result = waitlistSchema.safeParse(Object.fromEntries(formData));
    if (!result.success) {
      clientErrors = Object.fromEntries(result.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
      cancel();
      return;
    }
    submitting = true;
    return async ({ update }) => {
      try {
        await update();
      } finally {
        submitting = false;
      }
    };
  };

  let successContainer: HTMLElement | undefined = $state();

  $effect(() => {
    if (success && successContainer) successContainer.focus();
  });
</script>

<SitePage title={waitlist_heading()}>
  <div class="flex max-w-md flex-col gap-6">
    <p class={type.lede}>{waitlist_subheading()}</p>
    {#if success}
      <div bind:this={successContainer} tabindex="-1" role="status" aria-live="polite" class="outline-none">
        <StatusPanel as="h2" tone="success" title={waitlist_success_title()} lede={waitlist_success_message()} />
      </div>
    {:else}
      {#if generalError}
        <Alert variant="destructive"><AlertDescription>{generalError}</AlertDescription></Alert>
      {/if}
      <form method="POST" {@attach enhance(submit)} class="flex flex-col gap-4" novalidate>
        <Field>
          <FieldLabel for="email">{waitlist_email_label()}</FieldLabel>
          <Input
            type="email"
            id="email"
            name="email"
            required
            value={values["email"] ?? ""}
            placeholder={waitlist_email_placeholder()}
            aria-invalid={Boolean(errors["email"])}
            aria-describedby={errors["email"] ? "email-error" : undefined}
          />
          {#if errors["email"]}<FieldError id="email-error">{errors["email"]}</FieldError>{/if}
        </Field>
        <Button type="submit" disabled={submitting}>
          {submitting ? waitlist_button_loading() : waitlist_button()}
        </Button>
        <p class={type.small}>{waitlist_no_spam()}</p>
      </form>
    {/if}
  </div>
</SitePage>
