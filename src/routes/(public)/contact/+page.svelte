<script lang="ts">
  import ContactPage from "@hmziqrs/brand-svelte/blocks/content/contact-page.svelte";
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import StatusPanel from "@hmziqrs/brand-svelte/blocks/site/status-panel.svelte";
  import { Alert, AlertDescription } from "@hmziqrs/brand-svelte/ui/alert";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Field, FieldError, FieldLabel } from "@hmziqrs/brand-svelte/ui/field";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";
  import { type } from "@hmziqrs/brand-core/recipes";
  
  import { enhance, type SubmitFunction } from "$app/forms";
  import { contactPage } from "#lib/pages.ts";
  import { contact_email } from "#lib/paraglide/messages/contact_email.js";
  import { contact_email_placeholder } from "#lib/paraglide/messages/contact_email_placeholder.js";
  import { contact_form_title } from "#lib/paraglide/messages/contact_form_title.js";
  import { contact_lede } from "#lib/paraglide/messages/contact_lede.js";
  import { contact_message } from "#lib/paraglide/messages/contact_message.js";
  import { contact_message_placeholder } from "#lib/paraglide/messages/contact_message_placeholder.js";
  import { contact_name } from "#lib/paraglide/messages/contact_name.js";
  import { contact_name_placeholder } from "#lib/paraglide/messages/contact_name_placeholder.js";
  import { contact_send } from "#lib/paraglide/messages/contact_send.js";
  import { contact_sending } from "#lib/paraglide/messages/contact_sending.js";
  import { contact_subject } from "#lib/paraglide/messages/contact_subject.js";
  import { contact_subject_placeholder } from "#lib/paraglide/messages/contact_subject_placeholder.js";
  import { contact_success_body } from "#lib/paraglide/messages/contact_success_body.js";
  import { contact_success_title } from "#lib/paraglide/messages/contact_success_title.js";
  import { contactSchema } from "#lib/domains/contact/contract.ts";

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
    const result = contactSchema.safeParse(Object.fromEntries(formData));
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

  const page = $derived({ ...contactPage(), paragraphs: [contact_lede()] });
</script>

<ContactPage data={page}>
  {#snippet after()}
    <Section width="narrow" class="pb-16">
      <h2 class={type.title}>{contact_form_title()}</h2>
      {#if success}
        <div role="status">
          <StatusPanel as="h3" tone="success" title={contact_success_title()} lede={contact_success_body()} />
        </div>
      {:else}
        {#if generalError}
          <Alert variant="destructive"><AlertDescription>{generalError}</AlertDescription></Alert>
        {/if}
        <form method="POST" {@attach enhance(submit)} class="flex flex-col gap-6" novalidate>
        <Field>
          <FieldLabel for="name">{contact_name()}</FieldLabel>
          <Input
            type="text"
            id="name"
            name="name"
            required
            value={values["name"] ?? ""}
            placeholder={contact_name_placeholder()}
            aria-invalid={Boolean(errors["name"])}
            aria-describedby={errors["name"] ? "name-error" : undefined}
          />
          {#if errors["name"]}<FieldError id="name-error">{errors["name"]}</FieldError>{/if}
        </Field>
        <Field>
          <FieldLabel for="email">{contact_email()}</FieldLabel>
          <Input
            type="email"
            id="email"
            name="email"
            required
            value={values["email"] ?? ""}
            placeholder={contact_email_placeholder()}
            aria-invalid={Boolean(errors["email"])}
            aria-describedby={errors["email"] ? "email-error" : undefined}
          />
          {#if errors["email"]}<FieldError id="email-error">{errors["email"]}</FieldError>{/if}
        </Field>
        <Field>
          <FieldLabel for="subject">{contact_subject()}</FieldLabel>
          <Input
            type="text"
            id="subject"
            name="subject"
            required
            value={values["subject"] ?? ""}
            placeholder={contact_subject_placeholder()}
            aria-invalid={Boolean(errors["subject"])}
            aria-describedby={errors["subject"] ? "subject-error" : undefined}
          />
          {#if errors["subject"]}<FieldError id="subject-error">{errors["subject"]}</FieldError>{/if}
        </Field>
        <Field>
          <FieldLabel for="message">{contact_message()}</FieldLabel>
          <Textarea
            id="message"
            name="message"
            rows={5}
            value={values["message"] ?? ""}
            placeholder={contact_message_placeholder()}
            aria-invalid={Boolean(errors["message"])}
            aria-describedby={errors["message"] ? "message-error" : undefined}
          />
          {#if errors["message"]}<FieldError id="message-error">{errors["message"]}</FieldError>{/if}
        </Field>
          <Button type="submit" class="self-start" disabled={submitting}>
            {submitting ? contact_sending() : contact_send()}
          </Button>
        </form>
      {/if}
    </Section>
  {/snippet}
</ContactPage>
