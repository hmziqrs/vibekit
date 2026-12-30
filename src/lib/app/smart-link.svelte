<script lang="ts">
  import { getContext, type Snippet } from "svelte";
  import type { HTMLAnchorAttributes } from "svelte/elements";

  import { goto } from "$app/navigation";
  import type { AuthContext } from "#lib/auth.svelte.ts";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  interface Props extends HTMLAnchorAttributes {
    href: string;
    fallback?: string;
    children: Snippet;
  }

  const { href, fallback, children, ...rest }: Props = $props();

  const AUTH_PAGES = ["/login", "/register", "/forgot-password", "/reset-password"];

  const auth = getContext<AuthContext>("auth");

  function target(): string {
    if (auth.user) return AUTH_PAGES.includes(href) ? (fallback ?? "/app") : href;
    return href.startsWith("/app") || href.startsWith("/admin") ? (fallback ?? "/login") : href;
  }

  function open(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    void goto(localizeHref(target()));
  }
</script>

<a {...rest} href={localizeHref(href)} onclick={open}>{@render children()}</a>
