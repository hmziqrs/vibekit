<script lang="ts">
  import { refusalText } from "#lib/refusal-text.ts";
  import { common_generic_error } from "#lib/paraglide/messages/common_generic_error.js";
  import { settings_password_change_failed } from "#lib/paraglide/messages/settings_password_change_failed.js";
  import { settings_password_changing } from "#lib/paraglide/messages/settings_password_changing.js";
  import { settings_password_confirm } from "#lib/paraglide/messages/settings_password_confirm.js";
  import { settings_password_confirm_placeholder } from "#lib/paraglide/messages/settings_password_confirm_placeholder.js";
  import { settings_password_confirm_required } from "#lib/paraglide/messages/settings_password_confirm_required.js";
  import { settings_password_current } from "#lib/paraglide/messages/settings_password_current.js";
  import { settings_password_current_placeholder } from "#lib/paraglide/messages/settings_password_current_placeholder.js";
  import { settings_password_current_required } from "#lib/paraglide/messages/settings_password_current_required.js";
  import { settings_password_description } from "#lib/paraglide/messages/settings_password_description.js";
  import { settings_password_mismatch } from "#lib/paraglide/messages/settings_password_mismatch.js";
  import { settings_password_new } from "#lib/paraglide/messages/settings_password_new.js";
  import { settings_password_new_placeholder } from "#lib/paraglide/messages/settings_password_new_placeholder.js";
  import { settings_password_title } from "#lib/paraglide/messages/settings_password_title.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { createForm } from "@tanstack/svelte-form";
  import { z } from "zod/v4";

  import PasswordStrength from "#lib/app/password-strength.svelte";
  import TanstackField from "#lib/app/tanstack-field.svelte";
  import { authClient } from "#lib/auth-client.ts";
  import { extractFormError } from "#lib/form-utils.ts";
  import { password } from "#lib/validators/common.ts";

  const changePasswordSchema = z
    .object({
      confirmPassword: z.string().min(1, settings_password_confirm_required()),
      currentPassword: z.string().min(1, settings_password_current_required()),
      newPassword: password,
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: settings_password_mismatch(),
      path: ["confirmPassword"],
    });
  type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

  const form = createForm(() => ({
    defaultValues: {
      confirmPassword: "",
      currentPassword: "",
      newPassword: "",
    },
    onSubmit: async ({ value }: { value: ChangePasswordInput }) => {
      try {
        const res = await authClient.changePassword({
          currentPassword: value.currentPassword,
          newPassword: value.newPassword,
          revokeOtherSessions: true,
        });
        if (res.error) {
          return { form: refusalText(res.error, settings_password_change_failed()) };
        }
        form.reset();
        return null;
      } catch {
        return { form: common_generic_error() };
      }
    },
    validators: {
      onSubmit: changePasswordSchema,
    },
  }));
</script>

<SettingsSection title={settings_password_title()} description={settings_password_description()}>
  <div class="p-4">
    <form onsubmit={form.handleSubmit} novalidate class="flex flex-col gap-4">
      <form.Field name="currentPassword">
        {#snippet children(field)}
          <TanstackField
            field={field as never}
            label={settings_password_current()}
            type="password"
            placeholder={settings_password_current_placeholder()}
          />
        {/snippet}
      </form.Field>
      <form.Field name="newPassword">
        {#snippet children(field)}
          <TanstackField
            field={field as never}
            label={settings_password_new()}
            type="password"
            placeholder={settings_password_new_placeholder()}
          />
          <PasswordStrength password={field.state.value} />
        {/snippet}
      </form.Field>
      <form.Field name="confirmPassword">
        {#snippet children(field)}
          <TanstackField
            field={field as never}
            label={settings_password_confirm()}
            type="password"
            placeholder={settings_password_confirm_placeholder()}
          />
        {/snippet}
      </form.Field>
      <form.Subscribe selector={(state) => extractFormError(state.errorMap?.onSubmit)}>
        {#snippet children(errorMessage)}
          {#if errorMessage}
            <Notice tone="destructive" title={errorMessage} />
          {/if}
        {/snippet}
      </form.Subscribe>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {#snippet children(isSubmitting)}
          <div>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? settings_password_changing() : settings_password_title()}
            </Button>
          </div>
        {/snippet}
      </form.Subscribe>
    </form>
  </div>
</SettingsSection>
