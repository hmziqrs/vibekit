<script lang="ts">
  import { account_log_out } from "#lib/paraglide/messages/account_log_out.js";
  import { security_browser_on_os } from "#lib/paraglide/messages/security_browser_on_os.js";
  import { security_last_active } from "#lib/paraglide/messages/security_last_active.js";
  import { security_session_revoke_failed } from "#lib/paraglide/messages/security_session_revoke_failed.js";
  import { security_sessions_description } from "#lib/paraglide/messages/security_sessions_description.js";
  import { security_sessions_load_failed } from "#lib/paraglide/messages/security_sessions_load_failed.js";
  import { security_sessions_revoke_failed } from "#lib/paraglide/messages/security_sessions_revoke_failed.js";
  import { security_sessions_sign_out_others } from "#lib/paraglide/messages/security_sessions_sign_out_others.js";
  import { security_sessions_title } from "#lib/paraglide/messages/security_sessions_title.js";
  import { security_this_device } from "#lib/paraglide/messages/security_this_device.js";
  import { security_unknown_ip } from "#lib/paraglide/messages/security_unknown_ip.js";
  import SettingsSection from "@hmziqrs/brand-svelte/blocks/app/settings/settings-section.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { authClient } from "#lib/auth-client.ts";
  import { formatDate } from "#lib/i18n.svelte.ts";
  import { parseUserAgent } from "#src/routes/(app)/_settings/user-agent.ts";

  interface SessionEntry {
    createdAt?: Date | null;
    currentUserAgent?: boolean;
    expiresAt?: Date | null;
    id: string;
    ipAddress?: string | null;
    token: string;
    updatedAt?: Date | null;
    userAgent?: string | null;
    userId: string;
  }

  let activeSessions = $state<SessionEntry[]>([]);
  let loading = $state(false);
  let error = $state("");
  let currentSessionId = $state("");

  async function loadSessions() {
    try {
      const sessionRes = await authClient.getSession();
      if (sessionRes.data?.session) {
        currentSessionId = sessionRes.data.session.id;
      }
      const res = await authClient.listSessions();
      if (res.error) throw new Error(res.error.message);
      if (res.data) {
        activeSessions = res.data
          .toSorted((a, b) => {
            const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
            const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
            return bTime - aTime;
          })
          .slice(0, 10);
        const hasCurrent = activeSessions.some((s) => s.id === currentSessionId);
        if (!hasCurrent && sessionRes.data?.session) {
          activeSessions.unshift({
            createdAt: sessionRes.data.session.createdAt ?? null,
            currentUserAgent: false,
            expiresAt: sessionRes.data.session.expiresAt ?? null,
            id: sessionRes.data.session.id,
            ipAddress: sessionRes.data.session.ipAddress ?? null,
            token: sessionRes.data.session.token,
            updatedAt: sessionRes.data.session.updatedAt ?? null,
            userAgent: sessionRes.data.session.userAgent ?? null,
            userId: sessionRes.data.session.userId,
          });
        }
      }
    } catch {
      error = security_sessions_load_failed();
    }
  }

  async function revokeSession(token: string) {
    loading = true;
    error = "";
    try {
      const res = await authClient.revokeSession({ token });
      if (res.error) {
        error = res.error.message ?? security_session_revoke_failed();
      }
      await loadSessions();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : security_session_revoke_failed();
    }
    loading = false;
  }

  async function revokeOtherSessions() {
    loading = true;
    error = "";
    try {
      const res = await authClient.revokeOtherSessions();
      if (res.error) {
        error = res.error.message ?? security_sessions_revoke_failed();
      }
      await loadSessions();
    } catch (caught) {
      error = caught instanceof Error ? caught.message : security_sessions_revoke_failed();
    }
    loading = false;
  }

  $effect(() => {
    void loadSessions();
  });
</script>

<SettingsSection title={security_sessions_title()} description={security_sessions_description()}>
  {#snippet actions()}
    {#if activeSessions.length > 1}
      <Button size="sm" variant="outline" onclick={revokeOtherSessions} disabled={loading}>
        {security_sessions_sign_out_others()}
      </Button>
    {/if}
  {/snippet}
  <div class="p-4">
    <div class="flex flex-col gap-3">
      {#if error}
        <Notice tone="destructive" title={error} />
      {/if}
      {#each activeSessions as session (session.id)}
        {const isCurrent = $derived(session.id === currentSessionId)}
        {const ua = $derived(parseUserAgent(session.userAgent))}
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="flex flex-wrap items-center gap-2 text-sm font-medium">
              {security_browser_on_os({ browser: ua.browser, os: ua.os })}
              {#if isCurrent}
                <Tag tone="success">{security_this_device()}</Tag>
              {/if}
            </p>
            <p class="text-xs text-muted-foreground">
              <bdi>{session.ipAddress ?? security_unknown_ip()}</bdi>
              {#if session.updatedAt}
                · {security_last_active({ date: formatDate(session.updatedAt) })}
              {/if}
            </p>
          </div>
          {#if !isCurrent}
            <Button size="sm" variant="ghost" onclick={() => revokeSession(session.token)} disabled={loading}>
              {account_log_out()}
            </Button>
          {/if}
        </div>
      {/each}
    </div>
  </div>
</SettingsSection>
