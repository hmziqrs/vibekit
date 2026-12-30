<script lang="ts">
  import SearchModal from "@hmziqrs/brand-svelte/components/search-modal.svelte";
  import { tick } from "svelte";

  import { searchOwnItems, type SearchHit as Hit } from "#lib/app/own-items.ts";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { search_hint } from "#lib/paraglide/messages/search_hint.js";
  import { search_loading } from "#lib/paraglide/messages/search_loading.js";
  import { search_min_chars } from "#lib/paraglide/messages/search_min_chars.js";
  import { search_no_results } from "#lib/paraglide/messages/search_no_results.js";
  import { search_placeholder } from "#lib/paraglide/messages/search_placeholder.js";
  import { search_recent } from "#lib/paraglide/messages/search_recent.js";
  import { search_results } from "#lib/paraglide/messages/search_results.js";
  import { search_type_blog } from "#lib/paraglide/messages/search_type_blog.js";
  import { search_type_item } from "#lib/paraglide/messages/search_type_item.js";
  import { search_type_page } from "#lib/paraglide/messages/search_type_page.js";
  import { search_view_all } from "#lib/paraglide/messages/search_view_all.js";

  const STORAGE_KEY = "vibekit:recent-searches";
  const MAX_RECENT = 5;
  const MAX_OWN_ITEMS = 5;
  const DEBOUNCE_MS = 250;

  let { open = $bindable(false) }: { open?: boolean } = $props();

  let query = $state("");
  let shownQuery = $state("");
  let hits = $state<Hit[]>([]);
  let total = $state(0);
  let loading = $state(false);
  let recent = $state<string[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    if (!open) return;
    recent = readRecent();
  });

  function readRecent(): string[] {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      return Array.isArray(stored) ? stored.filter((term): term is string => typeof term === "string") : [];
    } catch {
      return [];
    }
  }

  function remember(term: string) {
    const trimmed = term.trim();
    if (!trimmed) return;
    recent = [trimmed, ...recent.filter((entry) => entry !== trimmed)].slice(0, MAX_RECENT);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(recent));
  }

  async function search(term: string) {
    const trimmed = term.trim();
    if (trimmed.length < 2) {
      hits = [];
      total = 0;
      loading = false;
      return;
    }
    loading = true;
    const [items, content] = await Promise.all([
      searchOwnItems(trimmed, 1, MAX_OWN_ITEMS).catch(() => ({ hits: [], total: 0 })),
      searchPublic(trimmed),
    ]);
    if (trimmed !== query.trim()) return;
    hits = [...items.hits, ...content.hits];
    total = items.total + content.total;
    loading = false;
  }

  async function searchPublic(term: string): Promise<{ hits: Hit[]; total: number }> {
    try {
      const res = await fetch(`/api/search?${new URLSearchParams({ limit: "10", q: term })}`);
      const data = res.ok ? ((await res.json()) as { hits?: Hit[]; total?: number }) : {};
      return { hits: data.hits ?? [], total: data.total ?? 0 };
    } catch {
      return { hits: [], total: 0 };
    }
  }

  function onquery(value: string) {
    query = value;
    clearTimeout(timer);
    timer = setTimeout(() => void search(value), DEBOUNCE_MS);
  }

  function typeLabel(type: string): string {
    if (type === "blog_post") return search_type_blog();
    if (type === "item") return search_type_item();
    if (type === "page") return search_type_page();
    return type;
  }

  function hrefOf(hit: Hit): string {
    return hit.href ? localizeHref(hit.href) : fullResults();
  }

  function excerptOf(hit: Hit): string {
    return Object.values(hit.highlights ?? {}).flat()[0] ?? "";
  }

  const fullResults = () => localizeHref(`/app/search?q=${encodeURIComponent(query.trim())}`);

  const results = $derived.by(() => {
    if (query.trim().length < 2) {
      return recent.map((term) => ({ id: `recent:${term}`, title: term, kind: search_recent() }));
    }
    const found = hits.map((hit) => ({
      id: `${hit.entityType}:${hit.entityId}`,
      title: hit.title,
      excerpt: excerptOf(hit),
      kind: typeLabel(hit.entityType),
      href: hrefOf(hit),
    }));
    if (total <= hits.length) return found;
    return [...found, { id: "all", title: search_view_all({ count: total }), href: fullResults() }];
  });

  async function reopenWith(term: string) {
    await tick();
    shownQuery = term;
    onquery(term);
    open = true;
  }

  function onselect(item: { id: string; title: string }) {
    if (item.id.startsWith("recent:")) {
      void reopenWith(item.title);
      return;
    }
    remember(query);
  }

  function nothingMatches(value: string): string {
    return value.trim().length < 2 ? search_min_chars() : search_no_results({ query: value });
  }
</script>

<SearchModal
  bind:open
  hotkey={false}
  placeholder={search_placeholder()}
  query={shownQuery}
  {results}
  {loading}
  {onquery}
  {onselect}
  labels={{ loading: search_loading(), resultsLabel: search_results(), hint: search_hint(), nothingMatches }}
/>
