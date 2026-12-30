<script lang="ts">
  import { refusalText } from "#lib/refusal-text.ts";
  import { common_cancel } from "#lib/paraglide/messages/common_cancel.js";
  import { common_edit } from "#lib/paraglide/messages/common_edit.js";
  import { common_email } from "#lib/paraglide/messages/common_email.js";
  import { common_generic_error } from "#lib/paraglide/messages/common_generic_error.js";
  import { common_name } from "#lib/paraglide/messages/common_name.js";
  import { common_not_available } from "#lib/paraglide/messages/common_not_available.js";
  import { common_not_set } from "#lib/paraglide/messages/common_not_set.js";
  import { common_role } from "#lib/paraglide/messages/common_role.js";
  import { common_save } from "#lib/paraglide/messages/common_save.js";
  import { common_saving } from "#lib/paraglide/messages/common_saving.js";
  import { nav_app_profile } from "#lib/paraglide/messages/nav_app_profile.js";
  import { profile_avatar_alt } from "#lib/paraglide/messages/profile_avatar_alt.js";
  import { profile_avatar_change } from "#lib/paraglide/messages/profile_avatar_change.js";
  import { profile_avatar_failed } from "#lib/paraglide/messages/profile_avatar_failed.js";
  import { profile_bio } from "#lib/paraglide/messages/profile_bio.js";
  import { profile_bio_placeholder } from "#lib/paraglide/messages/profile_bio_placeholder.js";
  import { profile_description } from "#lib/paraglide/messages/profile_description.js";
  import { profile_details_description } from "#lib/paraglide/messages/profile_details_description.js";
  import { profile_details_title } from "#lib/paraglide/messages/profile_details_title.js";
  import { profile_display_name } from "#lib/paraglide/messages/profile_display_name.js";
  import { profile_display_name_placeholder } from "#lib/paraglide/messages/profile_display_name_placeholder.js";
  import { profile_email_fixed } from "#lib/paraglide/messages/profile_email_fixed.js";
  import { profile_member_since } from "#lib/paraglide/messages/profile_member_since.js";
  import { profile_name_placeholder } from "#lib/paraglide/messages/profile_name_placeholder.js";
  import { profile_no_name } from "#lib/paraglide/messages/profile_no_name.js";
  import { profile_timezone } from "#lib/paraglide/messages/profile_timezone.js";
  import { profile_timezone_select } from "#lib/paraglide/messages/profile_timezone_select.js";
  import { profile_update_failed } from "#lib/paraglide/messages/profile_update_failed.js";
  import { profile_updated } from "#lib/paraglide/messages/profile_updated.js";
  import { role_user } from "#lib/paraglide/messages/role_user.js";
  import { upload_failed } from "#lib/paraglide/messages/upload_failed.js";
  import { upload_uploading } from "#lib/paraglide/messages/upload_uploading.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import { createForm } from "@tanstack/svelte-form";
  import { getContext } from "svelte";
  import type { z } from "zod/v4";

  import { invalidate } from "$app/navigation";
  import TanstackField from "#lib/app/tanstack-field.svelte";
  import { authClient } from "#lib/auth-client.ts";
  import type { AuthContext } from "#lib/auth.svelte.ts";
  import { extractFormError } from "#lib/form-utils.ts";
  import { formatDate } from "#lib/i18n.svelte.ts";
  import { getFieldError } from "#lib/form-utils.ts";
  import { updateProfileSchema } from "#lib/domains/users/contract.ts";
  import { readApiError } from "#src/routes/(app)/errors.ts";
  import FieldSelect from "#src/routes/(app)/field-select.svelte";
  import { roleLabel } from "#src/routes/(app)/labels.ts";

  type ProfileInput = z.infer<typeof updateProfileSchema>;

  const auth = getContext<AuthContext>("auth");
  let isEditing = $state(false);
  let successMessage = $state("");
  let avatarUploading = $state(false);
  let avatarError = $state("");

  const commonTimezones = [
    "UTC",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Toronto",
    "America/Vancouver",
    "America/Sao_Paulo",
    "Europe/London",
    "Europe/Paris",
    "Europe/Berlin",
    "Europe/Madrid",
    "Europe/Amsterdam",
    "Europe/Rome",
    "Europe/Stockholm",
    "Europe/Warsaw",
    "Asia/Tokyo",
    "Asia/Shanghai",
    "Asia/Hong_Kong",
    "Asia/Singapore",
    "Asia/Kolkata",
    "Asia/Dubai",
    "Asia/Seoul",
    "Australia/Sydney",
    "Australia/Melbourne",
    "Pacific/Auckland",
  ];
  const timezoneOptions = $derived([
    { value: "", label: profile_timezone_select() },
    ...commonTimezones.map((tz) => ({ value: tz, label: tz })),
  ]);

  function startEditing() {
    successMessage = "";
    isEditing = true;
  }

  function cancelEditing() {
    successMessage = "";
    isEditing = false;
    form.reset();
  }

  const form = createForm(() => ({
    defaultValues: {
      bio: (auth.user?.bio as string | null | undefined) ?? "",
      displayName: (auth.user?.displayName as string | null | undefined) ?? "",
      name: auth.user?.name || "",
      timezone: (auth.user?.timezone as string | null | undefined) ?? "",
    },
    onSubmit: async ({ value }: { value: ProfileInput }) => {
      try {
        const res = await authClient.updateUser({
          bio: value.bio || null,
          displayName: value.displayName || null,
          name: (value.name ?? "").trim(),
          timezone: value.timezone || null,
        } as Parameters<typeof authClient.updateUser>[0]);
        if (res.error) return { form: refusalText(res.error, profile_update_failed()) };
        await invalidate("app:auth");
        successMessage = profile_updated();
        isEditing = false;
        return null;
      } catch {
        return { form: common_generic_error() };
      }
    },
    validators: { onSubmit: updateProfileSchema as never },
  }));

  async function handleAvatarUpload(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    avatarError = "";
    avatarUploading = true;
    try {
      const formData = new FormData();
      formData.append("avatar", file);
      const res = await fetch("/api/upload-avatar", { body: formData, method: "POST" });
      if (!res.ok) {
        avatarError = await readApiError(res, upload_failed());
        return;
      }
      await invalidate("app:auth");
    } catch {
      avatarError = profile_avatar_failed();
    } finally {
      avatarUploading = false;
      input.value = "";
    }
  }

  const details = $derived([
    { label: common_name(), value: auth.user?.name || profile_no_name() },
    { label: profile_display_name(), value: auth.user?.displayName || common_not_set() },
    { label: profile_bio(), value: auth.user?.bio || common_not_set() },
    { label: profile_timezone(), value: auth.user?.timezone || common_not_set() },
  ]);
</script>

<AppPage width="narrow">
  <div class="flex flex-col gap-6">
    <AppPageHeader title={nav_app_profile()} description={profile_description()} />

    <div class="flex flex-wrap items-center gap-4">
      {#if auth.user?.image}
        <img
          src={auth.user.image}
          alt={profile_avatar_alt()}
          width="64"
          height="64"
          loading="lazy"
          class="size-16 rounded-full object-cover"
        />
      {:else}
        <span class="flex size-16 items-center justify-center rounded-full bg-muted text-xl font-medium">
          {auth.user?.name?.charAt(0)?.toUpperCase() || "?"}
        </span>
      {/if}
      <div class="min-w-0">
        <p class="font-medium"><bdi>{auth.user?.displayName || auth.user?.name || role_user()}</bdi></p>
        <p class="text-sm text-muted-foreground"><bdi>{auth.user?.email || ""}</bdi></p>
      </div>
      <FieldRow for="avatar" label={avatarUploading ? upload_uploading() : profile_avatar_change()}>
        {#snippet control()}
          <Input
            id="avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onchange={handleAvatarUpload}
            disabled={avatarUploading}
          />
        {/snippet}
      </FieldRow>
    </div>
    {#if avatarError}
      <Notice tone="destructive" title={avatarError} />
    {/if}

    <dl class="grid gap-3 sm:grid-cols-2">
      <div>
        <dt class="text-sm text-muted-foreground">{common_role()}</dt>
        <dd>{roleLabel(auth.user?.role || "user")}</dd>
      </div>
      <div>
        <dt class="text-sm text-muted-foreground">{profile_member_since()}</dt>
        <dd>
          {auth.user?.createdAt
            ? formatDate(String(auth.user.createdAt), { day: "numeric", month: "long", year: "numeric" })
            : common_not_available()}
        </dd>
      </div>
    </dl>

    <SettingsSection title={profile_details_title()} description={profile_details_description()}>
      {#snippet actions()}
        {#if !isEditing}
          <Button size="sm" variant="outline" onclick={startEditing}>{common_edit()}</Button>
        {/if}
      {/snippet}
      <div class="p-4">
        {#if isEditing}
          <form
            onsubmit={(event: SubmitEvent) => {
              event.preventDefault();
              void form.handleSubmit();
            }}
            novalidate
            class="flex flex-col gap-4"
          >
            <form.Field name="name">
              {#snippet children(field)}
                <TanstackField field={field as never} label={common_name()} maxlength={100} placeholder={profile_name_placeholder()} />
              {/snippet}
            </form.Field>
            <form.Field name="displayName">
              {#snippet children(field)}
                <TanstackField
                  field={field as never}
                  label={profile_display_name()}
                  maxlength={100}
                  placeholder={profile_display_name_placeholder()}
                />
              {/snippet}
            </form.Field>
            <form.Field name="bio">
              {#snippet children(field)}
                <FieldRow for={field.name} label={profile_bio()} error={field.state.meta.errors.length ? getFieldError(field.state.meta.errors as never) : undefined}>
                  {#snippet control()}
                    <Textarea
                      id={field.name}
                      name={field.name}
                      maxlength={500}
                      rows={3}
                      placeholder={profile_bio_placeholder()}
                      value={field.state.value ?? ""}
                      onblur={() => field.handleBlur()}
                      oninput={(event) => field.handleChange(event.currentTarget.value)}
                    />
                  {/snippet}
                </FieldRow>
              {/snippet}
            </form.Field>
            <form.Field name="timezone">
              {#snippet children(field)}
                <FieldRow for={field.name} label={profile_timezone()}>
                  {#snippet control()}
                    <FieldSelect
                      id={field.name}
                      name={field.name}
                      value={field.state.value ?? ""}
                      options={timezoneOptions}
                      onblur={() => field.handleBlur()}
                      onchange={(event) => field.handleChange(event.currentTarget.value)}
                    />
                  {/snippet}
                </FieldRow>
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
                  <Button type="submit" disabled={isSubmitting}>{isSubmitting ? common_saving() : common_save()}</Button>
                  <Button variant="outline" onclick={cancelEditing}>{common_cancel()}</Button>
                </div>
              {/snippet}
            </form.Subscribe>
          </form>
        {:else}
          {#if successMessage}
            <Notice tone="success" title={successMessage} />
          {/if}
          <dl class="flex flex-col gap-3">
            {#each details as detail (detail.label)}
              <div>
                <dt class="text-sm text-muted-foreground">{detail.label}</dt>
                <dd><bdi>{detail.value}</bdi></dd>
              </div>
            {/each}
          </dl>
        {/if}
      </div>
    </SettingsSection>

    <SettingsSection title={common_email()} description={profile_email_fixed()}>
      <div class="p-4">
        <p><bdi>{auth.user?.email || common_not_available()}</bdi></p>
      </div>
    </SettingsSection>
  </div>
</AppPage>
