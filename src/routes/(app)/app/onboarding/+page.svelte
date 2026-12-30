<script lang="ts">
  import { billing_pricing_get_started } from "#lib/paraglide/messages/billing_pricing_get_started.js";
  import { common_back } from "#lib/paraglide/messages/common_back.js";
  import { common_continue } from "#lib/paraglide/messages/common_continue.js";
  import { common_generic_error } from "#lib/paraglide/messages/common_generic_error.js";
  import { common_invalid_input } from "#lib/paraglide/messages/common_invalid_input.js";
  import { common_not_set } from "#lib/paraglide/messages/common_not_set.js";
  import { common_saving } from "#lib/paraglide/messages/common_saving.js";
  import { nav_app_profile } from "#lib/paraglide/messages/nav_app_profile.js";
  import { onboarding_bio_placeholder } from "#lib/paraglide/messages/onboarding_bio_placeholder.js";
  import { onboarding_display_name_placeholder } from "#lib/paraglide/messages/onboarding_display_name_placeholder.js";
  import { onboarding_done_intro } from "#lib/paraglide/messages/onboarding_done_intro.js";
  import { onboarding_done_title } from "#lib/paraglide/messages/onboarding_done_title.js";
  import { onboarding_go_dashboard } from "#lib/paraglide/messages/onboarding_go_dashboard.js";
  import { onboarding_intro } from "#lib/paraglide/messages/onboarding_intro.js";
  import { onboarding_next_items } from "#lib/paraglide/messages/onboarding_next_items.js";
  import { onboarding_next_profile } from "#lib/paraglide/messages/onboarding_next_profile.js";
  import { onboarding_next_two_factor } from "#lib/paraglide/messages/onboarding_next_two_factor.js";
  import { onboarding_profile_intro } from "#lib/paraglide/messages/onboarding_profile_intro.js";
  import { onboarding_progress } from "#lib/paraglide/messages/onboarding_progress.js";
  import { onboarding_save_failed } from "#lib/paraglide/messages/onboarding_save_failed.js";
  import { onboarding_skip } from "#lib/paraglide/messages/onboarding_skip.js";
  import { onboarding_step_done } from "#lib/paraglide/messages/onboarding_step_done.js";
  import { onboarding_step_welcome } from "#lib/paraglide/messages/onboarding_step_welcome.js";
  import { onboarding_timezone_intro } from "#lib/paraglide/messages/onboarding_timezone_intro.js";
  import { onboarding_timezone_search } from "#lib/paraglide/messages/onboarding_timezone_search.js";
  import { onboarding_timezone_search_placeholder } from "#lib/paraglide/messages/onboarding_timezone_search_placeholder.js";
  import { onboarding_welcome } from "#lib/paraglide/messages/onboarding_welcome.js";
  import { onboarding_welcome_named } from "#lib/paraglide/messages/onboarding_welcome_named.js";
  import { profile_bio } from "#lib/paraglide/messages/profile_bio.js";
  import { profile_display_name } from "#lib/paraglide/messages/profile_display_name.js";
  import { profile_timezone } from "#lib/paraglide/messages/profile_timezone.js";
  import { profile_timezone_choose } from "#lib/paraglide/messages/profile_timezone_choose.js";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";
  import FieldRow from "@hmziqrs/brand-svelte/blocks/app/settings/field-row.svelte";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import { getContext } from "svelte";
  import { z } from "zod/v4";

  import { goto } from "$app/navigation";
  import type { AuthContext } from "#lib/auth.svelte.ts";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { bio as bioValidator, onboardingSchema, timezone as timezoneValidator } from "#lib/domains/users/contract.ts";
  import { displayName as displayNameValidator } from "#lib/validators.ts";
  import { errorText, request } from "#src/routes/(app)/errors.ts";
  import FieldSelect from "#src/routes/(app)/field-select.svelte";

  const onboardingProfileSchema = z.object({ bio: bioValidator, displayName: displayNameValidator });
  const onboardingTimezoneSchema = z.object({ timezone: timezoneValidator });

  const auth = getContext<AuthContext>("auth");

  const TOTAL_STEPS = 4;
  const MAX_TIMEZONES = 50;
  let currentStep = $state(0);
  let saving = $state(false);
  let error = $state("");

  let displayName = $state(auth.user?.displayName ?? "");
  let bio = $state(auth.user?.bio ?? "");
  let timezone = $state(auth.user?.timezone ?? "");

  const timezones = Intl.supportedValuesOf("timeZone");
  let tzSearch = $state("");
  const timezoneOptions = $derived([
    { value: "", label: common_not_set() },
    ...timezones
      .filter((tz) => tz.toLowerCase().includes(tzSearch.toLowerCase()))
      .slice(0, MAX_TIMEZONES)
      .map((tz) => ({ value: tz, label: tz })),
  ]);

  const stepTitles = $derived([
    onboarding_step_welcome(),
    nav_app_profile(),
    profile_timezone(),
    onboarding_step_done(),
  ]);

  async function post(url: string, body: unknown) {
    await request(url, onboarding_save_failed(), "POST", body);
  }

  async function run(task: () => Promise<void>) {
    saving = true;
    error = "";
    try {
      await task();
    } catch (caught) {
      error = errorText(caught, common_generic_error());
    } finally {
      saving = false;
    }
  }

  const saveStep = (step: number) => post("/api/user/onboarding", onboardingSchema.parse({ step }));

  function finish(target: string) {
    return run(async () => {
      await post("/api/user/onboarding", onboardingSchema.parse({ completed: true }));
      await goto(localizeHref(target));
    });
  }

  function start() {
    return run(async () => {
      await saveStep(0);
      currentStep = 1;
    });
  }

  async function saveProfileAndNext() {
    error = "";
    const parsed = onboardingProfileSchema.safeParse({ bio: bio || null, displayName: displayName || null });
    if (!parsed.success) {
      error = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    await run(async () => {
      await post("/api/auth/update-user", parsed.data);
      await saveStep(1);
      currentStep = 2;
    });
  }

  async function saveTimezoneAndNext() {
    error = "";
    const parsed = onboardingTimezoneSchema.safeParse({ timezone: timezone || null });
    if (!parsed.success) {
      error = parsed.error.issues[0]?.message ?? common_invalid_input();
      return;
    }
    await run(async () => {
      await post("/api/auth/update-user", parsed.data);
      await saveStep(2);
      currentStep = 3;
    });
  }
</script>

<AppPage width="narrow">
  <div class="flex flex-col gap-6">
    {#if error}
      <Notice tone="destructive" title={error} />
    {/if}

    <Card.Root>
      <Card.Content>
        <div class="flex flex-col gap-4">
          {#if currentStep === 0}
            <h1 class="text-xl font-medium">
              {auth.user?.name ? onboarding_welcome_named({ name: auth.user.name }) : onboarding_welcome()}
            </h1>
            <p class="text-sm text-muted-foreground">{onboarding_intro()}</p>
            <div><Button onclick={start} disabled={saving}>{billing_pricing_get_started()}</Button></div>
          {:else if currentStep === 1}
            <h1 class="text-xl font-medium">{nav_app_profile()}</h1>
            <p class="text-sm text-muted-foreground">{onboarding_profile_intro()}</p>
            <FieldRow for="displayName" label={profile_display_name()}>
              {#snippet control()}
                <Input id="displayName" bind:value={displayName} placeholder={onboarding_display_name_placeholder()} maxlength={100} />
              {/snippet}
            </FieldRow>
            <FieldRow for="bio" label={profile_bio()}>
              {#snippet control()}
                <Textarea id="bio" bind:value={bio} placeholder={onboarding_bio_placeholder()} rows={3} maxlength={500} />
              {/snippet}
            </FieldRow>
            <p class="text-xs text-muted-foreground" dir="ltr">{bio.length}/500</p>
            <div class="flex gap-3">
              <Button variant="outline" onclick={() => (currentStep = 0)}>{common_back()}</Button>
              <Button onclick={saveProfileAndNext} disabled={saving}>{saving ? common_saving() : common_continue()}</Button>
            </div>
          {:else if currentStep === 2}
            <h1 class="text-xl font-medium">{profile_timezone()}</h1>
            <p class="text-sm text-muted-foreground">{onboarding_timezone_intro()}</p>
            <Input bind:value={tzSearch} placeholder={onboarding_timezone_search_placeholder()} aria-label={onboarding_timezone_search()} />
            <FieldSelect bind:value={timezone} options={timezoneOptions} aria-label={profile_timezone_choose()} />
            <div class="flex gap-3">
              <Button variant="outline" onclick={() => (currentStep = 1)}>{common_back()}</Button>
              <Button onclick={saveTimezoneAndNext} disabled={saving}>{saving ? common_saving() : common_continue()}</Button>
            </div>
          {:else}
            <h1 class="text-xl font-medium">{onboarding_done_title()}</h1>
            <p class="text-sm text-muted-foreground">{onboarding_done_intro()}</p>
            <ul class="flex list-disc flex-col gap-2 ps-6 text-sm">
              <li>{onboarding_next_items()}</li>
              <li>{onboarding_next_profile()}</li>
              <li>{onboarding_next_two_factor()}</li>
            </ul>
            <div>
              <Button onclick={() => finish("/app/dashboard?onboarded=true")} disabled={saving}>
                {onboarding_go_dashboard()}
              </Button>
            </div>
          {/if}
        </div>
      </Card.Content>
    </Card.Root>

    <div class="flex items-center justify-between gap-3">
      <span class="text-sm text-muted-foreground">
        {onboarding_progress({ step: currentStep + 1, total: TOTAL_STEPS })} · {stepTitles[currentStep]}
      </span>
      <Button variant="ghost" size="sm" onclick={() => finish("/app/dashboard")} disabled={saving}>
        {onboarding_skip()}
      </Button>
    </div>
    <progress class="h-1 w-full accent-brand" max={TOTAL_STEPS} value={currentStep + 1} aria-label={stepTitles[currentStep]}></progress>
  </div>
</AppPage>
