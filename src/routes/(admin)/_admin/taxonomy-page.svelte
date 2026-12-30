<script lang="ts">
  import PageTrail from "#lib/app/page-trail.svelte";
  import { nav_admin_blog } from "#lib/paraglide/messages/nav_admin_blog.js";
  import { admin_common_actions } from "#lib/paraglide/messages/admin_common_actions.js";
  import { admin_common_cancel } from "#lib/paraglide/messages/admin_common_cancel.js";
  import { admin_common_create } from "#lib/paraglide/messages/admin_common_create.js";
  import { admin_common_delete } from "#lib/paraglide/messages/admin_common_delete.js";
  import { admin_common_description } from "#lib/paraglide/messages/admin_common_description.js";
  import { admin_common_edit } from "#lib/paraglide/messages/admin_common_edit.js";
  import { admin_common_name } from "#lib/paraglide/messages/admin_common_name.js";
  import { admin_common_saving } from "#lib/paraglide/messages/admin_common_saving.js";
  import { admin_common_slug } from "#lib/paraglide/messages/admin_common_slug.js";
  import { admin_common_update } from "#lib/paraglide/messages/admin_common_update.js";
  import { admin_taxonomy_order } from "#lib/paraglide/messages/admin_taxonomy_order.js";
  import { admin_taxonomy_posts } from "#lib/paraglide/messages/admin_taxonomy_posts.js";
  import CollectionToolbar from "@hmziqrs/brand-svelte/blocks/app/collection/collection-toolbar.svelte";
  import ConfirmAction from "@hmziqrs/brand-svelte/blocks/app/actions/confirm-action.svelte";
  import AppPage from "@hmziqrs/brand-svelte/blocks/app/shell/app-page.svelte";
  import AppPageHeader from "@hmziqrs/brand-svelte/blocks/app/shell/app-page-header.svelte";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import { createQuery } from "@tanstack/svelte-query";
  import type { ZodType } from "zod";

  import { getLocale, localizeHref } from "#lib/paraglide/runtime.js";

  import { attempt, confirmed, getJson, send } from "#src/routes/(admin)/_admin/api.ts";
  import ListTable from "#src/routes/(admin)/_admin/list-table.svelte";
  import { param, setQuery, sortParam, toggleSort } from "#src/routes/(admin)/_admin/query.ts";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";

  interface Item {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    postCount: number;
    sortOrder?: number;
  }

  interface Copy {
    title: string;
    create: string;
    createTitle: string;
    editTitle: string;
    search: string;
    empty: string;
    loadFailed: string;
    saveFailed: string;
    deleteTitle: string;
    deleteBody: string;
    deleteFailed: string;
  }

  interface Props {
    kind: "series" | "sections";
    ordered?: boolean;
    createSchema: ZodType;
    updateSchema: ZodType;
    copy: Copy;
  }

  let { kind, ordered = false, createSchema, updateSchema, copy }: Props = $props();

  let editing = $state<Item | null>(null);
  let formOpen = $state(false);
  let name = $state("");
  let slug = $state("");
  let description = $state("");
  let sortOrder = $state(0);
  let formError = $state("");
  let saving = $state(false);
  let deleteTarget = $state<Item | null>(null);
  let showDelete = $state(false);

  const prefix = $derived(kind === "series" ? "series" : "section");
  const search = $derived(param("q"));
  const sort = $derived(sortParam(ordered ? "sortOrder:asc" : "name:asc"));

  const itemsQuery = createQuery(() => ({
    queryFn: () => getJson<Record<string, Item[]>>(`/api/blog/${kind}`, copy.loadFailed),
    queryKey: ["admin", kind],
    retry: 1,
  }));

  function compare(a: Item, b: Item): number {
    const left = a[sort.key as keyof Item] ?? "";
    const right = b[sort.key as keyof Item] ?? "";
    const order =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right), getLocale());
    return sort.dir === "asc" ? order : -order;
  }

  const rows = $derived.by(() => {
    const needle = search.toLowerCase();
    return (itemsQuery.data?.[kind] ?? [])
      .filter((item) => item.name.toLowerCase().includes(needle) || item.slug.toLowerCase().includes(needle))
      .toSorted(compare);
  });

  function openForm(item: Item | null) {
    editing = item;
    name = item?.name ?? "";
    slug = item?.slug ?? "";
    description = item?.description ?? "";
    sortOrder = item?.sortOrder ?? 0;
    formError = "";
    formOpen = true;
  }

  function generateSlug() {
    slug = name
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/^-|-$/g, "");
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const base = { description: description || null, name, slug };
    const payload = ordered ? { ...base, sortOrder: Number(sortOrder) } : base;
    const result = (editing ? updateSchema : createSchema).safeParse(payload);
    if (!result.success) {
      formError = result.error.issues.map((issue) => issue.message).join(", ");
      return;
    }
    saving = true;
    formError = await attempt(async () => {
      const url = editing ? `/api/blog/${kind}/${editing.id}` : `/api/blog/${kind}`;
      await send(url, editing ? "PATCH" : "POST", copy.saveFailed, payload);
      formOpen = false;
      await itemsQuery.refetch();
    });
    saving = false;
  }

  function remove() {
    return confirmed(async () => {
      await send(`/api/blog/${kind}/${deleteTarget?.id}`, "DELETE", copy.deleteFailed);
      await itemsQuery.refetch();
    });
  }

  const columns = $derived([
    { key: "name", label: admin_common_name(), sortable: true },
    { key: "slug", label: admin_common_slug(), sortable: true },
    ...(ordered ? [{ key: "sortOrder", label: admin_taxonomy_order(), sortable: true }] : []),
    { key: "postCount", label: admin_taxonomy_posts(), sortable: true },
    { key: "description", label: admin_common_description() },
    { key: "actions", label: admin_common_actions(), end: true },
  ]);
</script>

<ConfirmAction
  bind:open={showDelete}
  title={copy.deleteTitle}
  description={copy.deleteBody}
  confirmLabel={admin_common_delete()}
  onConfirm={remove}
/>

{#snippet cell(row: Item, key: string)}
  {#if key === "name"}
    <span class="font-medium">{row.name}</span>
  {:else if key === "slug"}
    <bdi class="text-muted-foreground">{`/blog/${prefix}/${row.slug}`}</bdi>
  {:else if key === "sortOrder"}
    <span class="text-muted-foreground">{row.sortOrder}</span>
  {:else if key === "postCount"}
    <span class="text-muted-foreground">{row.postCount}</span>
  {:else if key === "description"}
    <span class="text-muted-foreground line-clamp-1">{row.description ?? "—"}</span>
  {:else}
    <div class="flex justify-end gap-2">
      <Button variant="outline" size="xs" onclick={() => openForm(row)}>{admin_common_edit()}</Button>
      <Button
        variant="destructive"
        size="xs"
        onclick={() => {
          deleteTarget = row;
          showDelete = true;
        }}
      >
        {admin_common_delete()}
      </Button>
    </div>
  {/if}
{/snippet}

{#snippet headerActions()}
  <Button onclick={() => (formOpen ? (formOpen = false) : openForm(null))}>
    {formOpen ? admin_common_cancel() : copy.create}
  </Button>
{/snippet}

<AppPage width="wide">
  <div class="flex flex-col gap-6">
    <AppPageHeader
      title={copy.title} 
      actions={headerActions}
    />
    <PageTrail crumbs={[{ label: nav_admin_blog(), href: localizeHref("/admin/blog") }, { label: copy.title }]} />
    {#if formOpen}
      <Card.Root>
        <Card.Header>
          <Card.Title>{editing ? copy.editTitle : copy.createTitle}</Card.Title>
        </Card.Header>
        <Card.Content>
          <form onsubmit={save} class="flex flex-col gap-4">
            {#if formError}
              <Notice tone="destructive" title={formError} />
            {/if}
            <TextField id="{prefix}-name" label={admin_common_name()} bind:value={name} oninput={generateSlug} />
            <TextField id="{prefix}-slug" label={admin_common_slug()} bind:value={slug} />
            <TextField id="{prefix}-description" label={admin_common_description()} bind:value={description} />
            {#if ordered}
              <TextField id="{prefix}-order" label={admin_taxonomy_order()} type="number" min="0" bind:value={sortOrder} />
            {/if}
            <Button type="submit" class="self-start" disabled={saving}>
              {#if saving}
                {admin_common_saving()}
              {:else}
                {editing ? admin_common_update() : admin_common_create()}
              {/if}
            </Button>
          </form>
        </Card.Content>
      </Card.Root>
    {/if}
    <CollectionToolbar
      search={{
        value: search,
        label: copy.search,
        placeholder: copy.search,
        onChange: (value: string) => setQuery({ q: value }),
      }}
    />
    <ListTable
      {columns}
      {cell}
      {rows}
      {sort}
      onSort={(key) => toggleSort(key, sort)}
      status={itemsQuery.status}
      errorTitle={copy.loadFailed}
      onRetry={() => itemsQuery.refetch()}
      emptyText={copy.empty}
    />
  </div>
</AppPage>
