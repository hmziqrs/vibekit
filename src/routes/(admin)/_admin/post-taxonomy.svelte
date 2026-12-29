<script lang="ts">
  import { admin_common_loading } from "#lib/paraglide/messages/admin_common_loading.js";
  import { admin_post_create_one } from "#lib/paraglide/messages/admin_post_create_one.js";
  import { admin_post_no_section } from "#lib/paraglide/messages/admin_post_no_section.js";
  import { admin_post_no_sections } from "#lib/paraglide/messages/admin_post_no_sections.js";
  import { admin_post_no_series } from "#lib/paraglide/messages/admin_post_no_series.js";
  import { admin_post_no_tags } from "#lib/paraglide/messages/admin_post_no_tags.js";
  import { admin_post_remove_series } from "#lib/paraglide/messages/admin_post_remove_series.js";
  import { admin_post_remove_tag } from "#lib/paraglide/messages/admin_post_remove_tag.js";
  import { admin_post_search_tags } from "#lib/paraglide/messages/admin_post_search_tags.js";
  import { admin_post_section } from "#lib/paraglide/messages/admin_post_section.js";
  import { admin_post_section_label } from "#lib/paraglide/messages/admin_post_section_label.js";
  import { admin_post_sort_order } from "#lib/paraglide/messages/admin_post_sort_order.js";
  import { admin_post_tags } from "#lib/paraglide/messages/admin_post_tags.js";
  import { admin_post_terms_failed } from "#lib/paraglide/messages/admin_post_terms_failed.js";
  import { admin_posts_series } from "#lib/paraglide/messages/admin_posts_series.js";
  import { admin_series_search } from "#lib/paraglide/messages/admin_series_search.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";
  import Chip from "@hmziqrs/brand-svelte/components/chip.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import { Checkbox } from "@hmziqrs/brand-svelte/ui/checkbox";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import X from "@lucide/svelte/icons/x";
  import { createQuery } from "@tanstack/svelte-query";

  import { getJson } from "#src/routes/(admin)/_admin/api.ts";
  import type { PostForm } from "#src/routes/(admin)/_admin/post-form.svelte.ts";
  import SelectField from "#src/routes/(admin)/_admin/select-field.svelte";

  interface Term {
    id: string;
    name: string;
    postCount: number;
  }

  let { form }: { form: PostForm } = $props();

  let tagSearch = $state("");
  let seriesSearch = $state("");

  const terms = (kind: "tags" | "series" | "sections") => ({
    queryFn: async () => (await getJson<Record<string, Term[]>>(`/api/blog/${kind}`, admin_post_terms_failed()))[kind] ?? [],
    queryKey: ["admin", kind, "editor"],
    retry: 1,
  });

  const tagsQuery = createQuery(() => terms("tags"));
  const seriesQuery = createQuery(() => terms("series"));
  const sectionsQuery = createQuery(() => terms("sections"));

  function matching(list: Term[] | undefined, needle: string): Term[] {
    return (list ?? []).filter((term) => term.name.toLowerCase().includes(needle.toLowerCase()));
  }

  const filteredTags = $derived(matching(tagsQuery.data, tagSearch));
  const filteredSeries = $derived(matching(seriesQuery.data, seriesSearch));
  const chosenTags = $derived((tagsQuery.data ?? []).filter((tag) => form.tagIds.has(tag.id)));
  const chosenSeries = $derived((seriesQuery.data ?? []).filter((entry) => form.series.has(entry.id)));

  const sectionOptions = $derived([
    { value: "", label: admin_post_no_section() },
    ...(sectionsQuery.data ?? []).map((section) => ({ value: section.id, label: section.name })),
  ]);
</script>

{#snippet choices(list: Term[], isChosen: (id: string) => boolean, toggle: (id: string) => void)}
  <ul class="flex max-h-48 flex-col overflow-y-auto">
    {#each list as term (term.id)}
      <li>
        <label class="hover:bg-muted rounded-control flex items-center gap-2 p-1 text-sm">
          <Checkbox checked={isChosen(term.id)} onCheckedChange={() => toggle(term.id)} />
          <span class="flex-1">{term.name}</span>
          <span class="text-muted-foreground">{term.postCount}</span>
        </label>
      </li>
    {/each}
  </ul>
{/snippet}

<section class="flex flex-col gap-2">
  <h3 class="text-sm font-semibold">{admin_post_tags()}</h3>
  {#if chosenTags.length > 0}
    <div class="flex flex-wrap gap-2">
      {#each chosenTags as tag (tag.id)}
        <Chip onclick={() => form.toggleTag(tag.id)} aria-label={admin_post_remove_tag({ name: tag.name })}>
          {tag.name}
          <X class="size-3" aria-hidden="true" />
        </Chip>
      {/each}
    </div>
  {/if}
  <Input placeholder={admin_post_search_tags()} aria-label={admin_post_search_tags()} bind:value={tagSearch} />
  {#if tagsQuery.isPending}
    <p class="text-muted-foreground text-xs">{admin_common_loading()}</p>
  {:else if filteredTags.length > 0}
    {@render choices(filteredTags, (id) => form.tagIds.has(id), (id) => form.toggleTag(id))}
  {:else}
    <p class="text-muted-foreground text-xs">{admin_post_no_tags()}</p>
  {/if}
</section>

<section class="flex flex-col gap-2">
  <h3 class="text-sm font-semibold">{admin_post_section()}</h3>
  <SelectField
    label={admin_post_section_label()}
    hideLabel
    value={form.sectionId}
    options={sectionOptions}
    onChange={(value) => (form.sectionId = value)}
  />
  {#if sectionsQuery.data?.length === 0}
    <p class="text-muted-foreground text-xs">{admin_post_no_sections()}</p>
    <Button variant="link" size="sm" class="self-start" href={localizeHref("/admin/blog/sections")}>{admin_post_create_one()}</Button>
  {/if}
</section>

<section class="flex flex-col gap-2">
  <h3 class="text-sm font-semibold">{admin_posts_series()}</h3>
  {#each chosenSeries as entry (entry.id)}
    <div class="flex items-center gap-2 text-sm">
      <span class="flex-1 font-medium">{entry.name}</span>
      <Input
        class="w-24"
        type="number"
        min="0"
        aria-label={admin_post_sort_order()}
        value={form.series.get(entry.id)}
        onchange={(event: Event & { currentTarget: HTMLInputElement }) =>
          form.setSeriesOrder(entry.id, Number(event.currentTarget.value))}
      />
      <Button variant="ghost" size="icon-sm" aria-label={admin_post_remove_series()} onclick={() => form.toggleSeries(entry.id)}>
        <X class="size-4" aria-hidden="true" />
      </Button>
    </div>
  {/each}
  <Input placeholder={admin_series_search()} aria-label={admin_series_search()} bind:value={seriesSearch} />
  {#if seriesQuery.isPending}
    <p class="text-muted-foreground text-xs">{admin_common_loading()}</p>
  {:else if filteredSeries.length > 0}
    {@render choices(filteredSeries, (id) => form.series.has(id), (id) => form.toggleSeries(id))}
  {:else}
    <p class="text-muted-foreground text-xs">{admin_post_no_series()}</p>
    <Button variant="link" size="sm" class="self-start" href={localizeHref("/admin/blog/series")}>{admin_post_create_one()}</Button>
  {/if}
</section>
