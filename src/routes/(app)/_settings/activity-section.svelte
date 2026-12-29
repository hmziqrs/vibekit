<script lang="ts">
  import { security_activity_description } from "#lib/paraglide/messages/security_activity_description.js";
  import { security_activity_empty } from "#lib/paraglide/messages/security_activity_empty.js";
  import { security_activity_load_failed } from "#lib/paraglide/messages/security_activity_load_failed.js";
  import { security_activity_title } from "#lib/paraglide/messages/security_activity_title.js";
  import { security_browser_on_os } from "#lib/paraglide/messages/security_browser_on_os.js";
  import { security_event_account_locked } from "#lib/paraglide/messages/security_event_account_locked.js";
  import { security_event_account_unlocked } from "#lib/paraglide/messages/security_event_account_unlocked.js";
  import { security_event_login } from "#lib/paraglide/messages/security_event_login.js";
  import { security_event_login_failed } from "#lib/paraglide/messages/security_event_login_failed.js";
  import { security_event_logout } from "#lib/paraglide/messages/security_event_logout.js";
  import { security_event_new_device } from "#lib/paraglide/messages/security_event_new_device.js";
  import { security_event_passkey_added } from "#lib/paraglide/messages/security_event_passkey_added.js";
  import { security_event_passkey_removed } from "#lib/paraglide/messages/security_event_passkey_removed.js";
  import { security_event_password_change } from "#lib/paraglide/messages/security_event_password_change.js";
  import { security_event_social_linked } from "#lib/paraglide/messages/security_event_social_linked.js";
  import { security_event_social_unlinked } from "#lib/paraglide/messages/security_event_social_unlinked.js";
  import { security_event_suspicious } from "#lib/paraglide/messages/security_event_suspicious.js";
  import { security_event_two_factor_disabled } from "#lib/paraglide/messages/security_event_two_factor_disabled.js";
  import { security_event_two_factor_enabled } from "#lib/paraglide/messages/security_event_two_factor_enabled.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";

  import { formatDate } from "#lib/i18n.svelte.ts";
  import { parseUserAgent } from "#src/routes/(app)/_settings/user-agent.ts";

  interface SecurityEventEntry {
    createdAt: string | null;
    eventType: string;
    id: string;
    ipAddress: string | null;
    metadata: string | null;
    userAgent: string | null;
  }

  const eventLabels: Record<string, () => string> = {
    account_locked: () => security_event_account_locked(),
    account_unlocked: () => security_event_account_unlocked(),
    login: () => security_event_login(),
    login_failed: () => security_event_login_failed(),
    logout: () => security_event_logout(),
    new_device: () => security_event_new_device(),
    passkey_added: () => security_event_passkey_added(),
    passkey_removed: () => security_event_passkey_removed(),
    password_change: () => security_event_password_change(),
    social_account_linked: () => security_event_social_linked(),
    social_account_unlinked: () => security_event_social_unlinked(),
    suspicious_login: () => security_event_suspicious(),
    two_factor_disabled: () => security_event_two_factor_disabled(),
    two_factor_enabled: () => security_event_two_factor_enabled(),
  };

  let securityEvents = $state<SecurityEventEntry[]>([]);
  let loading = $state(true);
  let failed = $state(false);

  async function loadSecurityEvents() {
    try {
      const res = await fetch("/api/security-events");
      if (!res.ok) throw new Error(res.statusText);
      const data = (await res.json()) as { events: SecurityEventEntry[] };
      securityEvents = data.events ?? [];
    } catch {
      failed = true;
    } finally {
      loading = false;
    }
  }

  function formatEventType(type: string): string {
    return eventLabels[type]?.() ?? type;
  }

  function eventTone(type: string): "destructive" | "info" | "warning" {
    if (type === "login_failed" || type === "account_locked" || type === "suspicious_login") return "destructive";
    if (type === "new_device" || type === "password_change" || type === "two_factor_disabled") return "warning";
    return "info";
  }

  $effect(() => {
    void loadSecurityEvents();
  });
</script>

<SettingsSection title={security_activity_title()} description={security_activity_description()}>
  <div class="p-4">
    {#if loading}
      <Skeleton shape="details" rows={3} />
    {:else if failed}
      <Notice tone="destructive" title={security_activity_load_failed()} />
    {:else if securityEvents.length === 0}
      <p class="text-sm text-muted-foreground">{security_activity_empty()}</p>
    {:else}
      <ul class="flex flex-col gap-3">
        {#each securityEvents as evt (evt.id)}
          {const ua = $derived(parseUserAgent(evt.userAgent))}
          <li>
            <Tag tone={eventTone(evt.eventType)}>
              {formatEventType(evt.eventType)}
            </Tag>
            <p class="mt-1 text-xs text-muted-foreground">
              {security_browser_on_os({ browser: ua.browser, os: ua.os })}
              {#if evt.ipAddress}
                · <bdi>{evt.ipAddress}</bdi>
              {/if}
              {#if evt.createdAt}
                · {formatDate(evt.createdAt, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
              {/if}
            </p>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</SettingsSection>
