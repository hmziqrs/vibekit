<script lang="ts">
  import { common_remove } from "#lib/paraglide/messages/common_remove.js";
  import { security_passkey_add } from "#lib/paraglide/messages/security_passkey_add.js";
  import { security_passkey_add_failed } from "#lib/paraglide/messages/security_passkey_add_failed.js";
  import { security_passkey_added } from "#lib/paraglide/messages/security_passkey_added.js";
  import { security_passkey_load_failed } from "#lib/paraglide/messages/security_passkey_load_failed.js";
  import { security_passkey_name } from "#lib/paraglide/messages/security_passkey_name.js";
  import { security_passkey_name_placeholder } from "#lib/paraglide/messages/security_passkey_name_placeholder.js";
  import { security_passkey_registering } from "#lib/paraglide/messages/security_passkey_registering.js";
  import { security_passkey_remove_body } from "#lib/paraglide/messages/security_passkey_remove_body.js";
  import { security_passkey_remove_failed } from "#lib/paraglide/messages/security_passkey_remove_failed.js";
  import { security_passkey_remove_title } from "#lib/paraglide/messages/security_passkey_remove_title.js";
  import { security_passkey_unnamed } from "#lib/paraglide/messages/security_passkey_unnamed.js";
  import { security_passkeys_description } from "#lib/paraglide/messages/security_passkeys_description.js";
  import { security_passkeys_title } from "#lib/paraglide/messages/security_passkeys_title.js";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";

  import { authClient } from "#lib/auth-client.ts";
  import { formatDate } from "#lib/i18n.svelte.ts";

  let confirmOpen = $state(false);
  let loading = $state(false);
  let error = $state("");
  let userPasskeys = $state<{ createdAt?: Date | null; id: string; name?: string }[]>([]);
  let deleteId = $state("");
  let name = $state("");

  async function loadPasskeys() {
    try {
      const res = await authClient.passkey.listUserPasskeys();
      if (res.error) throw new Error(res.error.message);
      if (res.data) {
        userPasskeys = res.data;
      }
    } catch {
      error = security_passkey_load_failed();
    }
  }

  async function addPasskey() {
    loading = true;
    error = "";
    try {
      const res = await authClient.passkey.addPasskey({
        name: name || undefined,
      });
      if (res.error) {
        error = res.error.message ?? security_passkey_add_failed();
        return;
      }
      name = "";
      await loadPasskeys();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : security_passkey_add_failed();
    } finally {
      loading = false;
    }
  }

  async function removePasskey() {
    if (!deleteId) return;
    loading = true;
    error = "";
    try {
      const res = await authClient.passkey.deletePasskey({ id: deleteId });
      if (res.error) {
        error = res.error.message ?? security_passkey_remove_failed();
        return;
      }
      deleteId = "";
      await loadPasskeys();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : security_passkey_remove_failed();
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void loadPasskeys();
  });
</script>

<ConfirmAction
  bind:open={confirmOpen}
  title={security_passkey_remove_title()}
  description={security_passkey_remove_body()}
  confirmLabel={common_remove()}
  onConfirm={async () => {
    await removePasskey();
    return error ? { message: error } : undefined;
  }}
/>

<SettingsSection title={security_passkeys_title()} description={security_passkeys_description()}>
  <div class="p-4">
    <div class="flex flex-col gap-3">
      {#if error}
        <Notice tone="destructive" title={error} />
      {/if}
      {#each userPasskeys as pk (pk.id)}
        <div class="flex items-center justify-between gap-3">
          <div>
            <p class="text-sm font-medium">{pk.name || security_passkey_unnamed()}</p>
            {#if pk.createdAt}
              <p class="text-xs text-muted-foreground">
                {security_passkey_added({ date: formatDate(pk.createdAt) })}
              </p>
            {/if}
          </div>
          <Button
            size="sm"
            variant="ghost"
            onclick={() => {
              deleteId = pk.id;
              confirmOpen = true;
            }}
          >
            {common_remove()}
          </Button>
        </div>
      {/each}
      <div class="flex gap-3">
        <Input
          bind:value={name}
          placeholder={security_passkey_name_placeholder()}
          aria-label={security_passkey_name()}
        />
        <Button onclick={addPasskey} disabled={loading}>
          {loading ? security_passkey_registering() : security_passkey_add()}
        </Button>
      </div>
    </div>
  </div>
</SettingsSection>
