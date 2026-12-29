<script lang="ts">
  import { common_all } from "#lib/paraglide/messages/common_all.js";
  import { search_failed } from "#lib/paraglide/messages/search_failed.js";
  import { search_filter_blog_posts } from "#lib/paraglide/messages/search_filter_blog_posts.js";
  import { search_filter_label } from "#lib/paraglide/messages/search_filter_label.js";
  import { search_filter_pages } from "#lib/paraglide/messages/search_filter_pages.js";
  import { search_filter_series } from "#lib/paraglide/messages/search_filter_series.js";
  import { search_loading } from "#lib/paraglide/messages/search_loading.js";
  import { search_none } from "#lib/paraglide/messages/search_none.js";
  import { search_none_hint } from "#lib/paraglide/messages/search_none_hint.js";
  import { search_page_title } from "#lib/paraglide/messages/search_page_title.js";
  import { search_page_title_query } from "#lib/paraglide/messages/search_page_title_query.js";
  import { search_prompt } from "#lib/paraglide/messages/search_prompt.js";
  import { search_results } from "#lib/paraglide/messages/search_results.js";
  import { search_results_count } from "#lib/paraglide/messages/search_results_count.js";
  import { searchOwnItems, type SearchHit as Hit } from "#lib/app/own-items.ts";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import { nav_app_items } from "#lib/paraglide/messages/nav_app_items.js";
  import { search_type_item } from "#lib/paraglide/messages/search_type_item.js";
  import { search_type_blog } from "#lib/paraglide/messages/search_type_blog.js";
  import { search_type_page } from "#lib/paraglide/messages/search_type_page.js";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import TabStrip from "@hmziqrs/brand-svelte/components/tab-strip.svelte";
  import TablePagination from "@hmziqrs/brand-svelte/blocks/app/table/table-pagination.svelte";
  import { page } from "$app/state";
  import { highlightMatch } from "#lib/utils/highlight-match.ts";
  import { errorText, request } from "#src/routes/(app)/errors.ts";
  import { pageParam, withParams } from "#src/routes/(app)/url-state.ts";
  import site from "#lib/site.ts";

  const PAGE_SIZE = 20;
  const OWN_ITEMS_IN_ALL = 5;
  const query = $derived(page.url.searchParams.get("q") ?? "");
  const activeType = $derived(page.url.searchParams.get("type") ?? "");
  const currentPage = $derived(pageParam(page.url));

  let results = $state<Hit[]>([]);
  let total = $state(0);
  let pagedTotal = $state(0);
  let isLoading = $state(false);
  let error = $state("");
  let latest = 0;

  const typeTabs = $derived(
    [
      { value: "", label: common_all() },
      { value: "item", label: nav_app_items() },
      { value: "blog_post", label: search_filter_blog_posts() },
      { value: "blog_series", label: search_filter_series() },
      { value: "page", label: search_filter_pages() },
    ].map((tab) => ({ ...tab, href: withParams(page.url, { type: tab.value, page: null }) })),
  );

  $effect(() => {
    void load(query, activeType, currentPage);
  });

  async function load(q: string, type: string, pageNumber: number) {
    const ticket = ++latest;
    error = "";
    if (q.trim().length < 2) {
      results = [];
      total = 0;
      pagedTotal = 0;
      return;
    }
    isLoading = true;
    try {
      const [items, content] = await Promise.all([
        type === "item" ? searchOwnItems(q.trim(), pageNumber, PAGE_SIZE) : type ? none() : searchOwnItems(q.trim(), 1, OWN_ITEMS_IN_ALL),
        type === "item" ? none() : searchPublic(q.trim(), type, pageNumber),
      ]);
      if (ticket !== latest) return;
      results = type || pageNumber === 1 ? [...items.hits, ...content.hits] : content.hits;
      total = items.total + content.total;
      pagedTotal = type === "item" ? items.total : content.total;
    } catch (caught) {
      if (ticket === latest) error = errorText(caught, search_failed());
    } finally {
      if (ticket === latest) isLoading = false;
    }
  }

  function none(): Promise<{ hits: Hit[]; total: number }> {
    return Promise.resolve({ hits: [], total: 0 });
  }

  async function searchPublic(q: string, type: string, pageNumber: number) {
    const params = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String((pageNumber - 1) * PAGE_SIZE),
      q,
    });
    if (type) params.set("types", type);
    const data = await request<{ hits?: Hit[]; total?: number }>(`/api/search?${params}`, search_failed());
    return { hits: data.hits ?? [], total: data.total ?? 0 };
  }

  function typeLabel(type: string): string {
    const labels: Record<string, () => string> = {
      blog_post: () => search_type_blog(),
      blog_series: () => search_filter_series(),
      item: () => search_type_item(),
      page: () => search_type_page(),
    };
    return labels[type]?.() ?? type;
  }

  function excerpt(result: Hit): string {
    return Object.values(result.highlights ?? {}).flat()[0] ?? "";
  }
</script>

<svelte:head>
  <title>{query ? search_page_title_query({ query }) : search_page_title()} — {site.name}</title>
</svelte:head>

<AppPage>
  <div class="flex flex-col gap-6">
    <AppPageHeader
      title={search_results()}
      description={query ? (isLoading ? search_loading() : search_results_count({ count: total, query })) : undefined}
    />

    <TabStrip driver="route" label={search_filter_label()} items={typeTabs} value={activeType} />

    {#if error}
      <Notice tone="destructive" title={error} />
    {/if}

    {#if isLoading}
      <Skeleton shape="details" rows={5} />
    {:else if results.length > 0}
      <ul class="flex flex-col gap-3">
        {#each results as result (result.entityId + result.entityType)}
          <li>
            <svelte:element
              this={result.href ? "a" : "div"}
              href={result.href ? localizeHref(result.href) : undefined}
              class="block rounded-card border border-border p-4"
            >
              <span class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-medium">{@html highlightMatch(result.title, query)}</span>
                <Tag>{typeLabel(result.entityType)}</Tag>
              </span>
              {#if excerpt(result)}
                <span class="mt-1 block text-sm text-muted-foreground">
                  {@html highlightMatch(excerpt(result).slice(0, 200), query)}
                </span>
              {/if}
            </svelte:element>
          </li>
        {/each}
      </ul>
      {#if pagedTotal > PAGE_SIZE || currentPage > 1}
        <TablePagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          total={pagedTotal}
          pageHref={(next: number) => withParams(page.url, { page: next > 1 ? String(next) : null })}
        />
      {/if}
    {:else if query.length >= 2}
      <EmptyState title={search_none({ query })} description={search_none_hint()} />
    {:else}
      <EmptyState title={search_prompt()} />
    {/if}
  </div>
</AppPage>
