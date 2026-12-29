<script lang="ts">
  import { security_disabling } from "#lib/paraglide/messages/security_disabling.js";
  import { security_push_blocked } from "#lib/paraglide/messages/security_push_blocked.js";
  import { security_push_description } from "#lib/paraglide/messages/security_push_description.js";
  import { security_push_disable } from "#lib/paraglide/messages/security_push_disable.js";
  import { security_push_enable } from "#lib/paraglide/messages/security_push_enable.js";
  import { security_push_enabled } from "#lib/paraglide/messages/security_push_enabled.js";
  import { security_push_enabling } from "#lib/paraglide/messages/security_push_enabling.js";
  import { security_push_title } from "#lib/paraglide/messages/security_push_title.js";
  import { security_push_unsupported } from "#lib/paraglide/messages/security_push_unsupported.js";
  import { settings_push_denied } from "#lib/paraglide/messages/settings_push_denied.js";
  import { settings_push_disable_failed } from "#lib/paraglide/messages/settings_push_disable_failed.js";
  import { settings_push_enable_failed } from "#lib/paraglide/messages/settings_push_enable_failed.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { readApiError } from "#src/routes/(app)/errors.ts";

  let supported = $state(false);
  let permission = $state<NotificationPermission | "default">("default");
  let loading = $state(false);
  let error = $state("");

  async function enablePush() {
    loading = true;
    error = "";
    try {
      const granted = await Notification.requestPermission();
      permission = granted;
      if (granted !== "granted") {
        error = settings_push_denied();
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const vapidKey = document.querySelector('meta[name="vapid-key"]')?.getAttribute("content") ?? "";
      const subscription = await registration.pushManager.subscribe({
        applicationServerKey: vapidKey,
        userVisibleOnly: true,
      });
      const res = await fetch("/api/push/subscribe", {
        body: JSON.stringify(subscription.toJSON()),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      if (!res.ok) throw new Error(await readApiError(res, settings_push_enable_failed()));
    } catch (caught) {
      error = caught instanceof Error ? caught.message : settings_push_enable_failed();
    } finally {
      loading = false;
    }
  }

  async function disablePush() {
    loading = true;
    error = "";
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const res = await fetch("/api/push/unsubscribe", {
          body: JSON.stringify({ endpoint: subscription.endpoint }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        });
        if (!res.ok) throw new Error(await readApiError(res, settings_push_disable_failed()));
        await subscription.unsubscribe();
      }
    } catch (caught) {
      error = caught instanceof Error ? caught.message : settings_push_disable_failed();
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    const available = "serviceWorker" in navigator && "PushManager" in window;
    supported = available;
    if (available) {
      permission = Notification.permission;
    }
  });
</script>

<SettingsSection title={security_push_title()} description={security_push_description()}>
  <div class="p-4">
    <div class="flex flex-col gap-3">
      {#if error}
        <Notice tone="destructive" title={error} />
      {/if}
      {#if !supported}
        <p class="text-sm text-muted-foreground">{security_push_unsupported()}</p>
      {:else if permission === "granted"}
        <p class="text-sm">{security_push_enabled()}</p>
        <div>
          <Button variant="outline" onclick={disablePush} disabled={loading}>
            {loading ? security_disabling() : security_push_disable()}
          </Button>
        </div>
      {:else if permission === "denied"}
        <p class="text-sm text-muted-foreground">{security_push_blocked()}</p>
      {:else}
        <div>
          <Button onclick={enablePush} disabled={loading}>
            {loading ? security_push_enabling() : security_push_enable()}
          </Button>
        </div>
      {/if}
    </div>
  </div>
</SettingsSection>
