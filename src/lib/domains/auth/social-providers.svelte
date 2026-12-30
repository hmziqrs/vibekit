<script lang="ts">
  import { siGithub } from "@hmziqrs/brand-core/brand-icons";
  import AuthDivider from "@hmziqrs/brand-svelte/blocks/app/auth/auth-divider.svelte";
  import ProviderButtons from "@hmziqrs/brand-svelte/blocks/app/auth/provider-buttons.svelte";

  import { signIn } from "#lib/auth-client.ts";
  import { refusalText } from "#lib/refusal-text.ts";
  import { social_failed } from "#lib/paraglide/messages/social_failed.js";
  import { brandkit_auth_or } from "#lib/paraglide/messages/brandkit_auth_or.js";

  type ProviderId = "google" | "github";

  let {
    providers,
    callbackURL,
    onerror,
  }: { providers: ProviderId[]; callbackURL: string; onerror: (message: string) => void } = $props();

  const LABELS = { google: "Google", github: "GitHub" };

  let attempt = $state(0);

  async function start(provider: ProviderId) {
    const failed = social_failed({ provider: LABELS[provider] });
    try {
      const result = await signIn.social({ callbackURL, provider });
      if (!result.error) return;
      onerror(refusalText(result.error, failed));
    } catch {
      onerror(failed);
    }
    attempt += 1;
  }
</script>

{#snippet googleIcon()}
  <svg class="size-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </svg>
{/snippet}

{#if providers.length > 0}
  {#key attempt}
    <ProviderButtons
      providers={providers.map((id) => ({
        id,
        label: LABELS[id],
        icon: id === "google" ? googleIcon : siGithub,
        onclick: () => void start(id),
      }))}
    />
  {/key}
  <AuthDivider label={brandkit_auth_or()} />
{/if}
