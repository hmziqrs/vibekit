<script lang="ts" generics="Row extends { id: string }">
  import { admin_table_select_row } from "#lib/paraglide/messages/admin_table_select_row.js";
  import RowCheckbox from "@hmziqrs/brand-svelte/blocks/app/table/row-checkbox.svelte";
  import SelectAllCheckbox from "@hmziqrs/brand-svelte/blocks/app/table/select-all-checkbox.svelte";
  import SortableHead from "@hmziqrs/brand-svelte/blocks/app/table/sortable-head.svelte";
  import TableStateRow from "@hmziqrs/brand-svelte/blocks/app/table/table-state-row.svelte";
  import AppTableFrame from "@hmziqrs/brand-svelte/blocks/app/table/app-table-frame.svelte";
  import ErrorState from "@hmziqrs/brand-svelte/blocks/app/states/error-state.svelte";
  import EmptyState from "@hmziqrs/brand-svelte/blocks/site/empty-state.svelte";
  import { Skeleton } from "@hmziqrs/brand-svelte/ui/skeleton";
  import * as Table from "@hmziqrs/brand-svelte/ui/table";
  import type { Snippet } from "svelte";

  interface Column {
    key: string;
    label: string;
    sortable?: boolean;
    end?: boolean;
  }

  interface Props {
    columns: readonly Column[];
    rows: Row[];
    cell: Snippet<[Row, string]>;
    emptyText: string;
    status?: "pending" | "error" | "success";
    errorTitle?: string;
    onRetry?: () => void;
    sort?: { key: string; dir: "asc" | "desc" };
    onSort?: (key: string) => void;
    selected?: Set<string>;
    onSelected?: (selected: Set<string>) => void;
  }

  let {
    columns,
    rows,
    cell,
    emptyText,
    status = "success",
    errorTitle,
    onRetry,
    sort,
    onSort,
    selected,
    onSelected,
  }: Props = $props();

  const span = $derived(columns.length + (selected ? 1 : 0));
  const allSelected = $derived(rows.length > 0 && rows.every((row) => selected?.has(row.id)));
  const someSelected = $derived(!allSelected && rows.some((row) => selected?.has(row.id)));

  function setRow(id: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    onSelected?.(next);
  }
</script>

<AppTableFrame class="overflow-x-auto">
  <Table.Root>
    <Table.Header>
      <Table.Row>
        {#if selected}
          <Table.Head class="w-8">
            <SelectAllCheckbox
              checked={allSelected}
              indeterminate={someSelected}
              onCheckedChange={(checked) => onSelected?.(new Set(checked ? rows.map((row) => row.id) : []))}
            />
          </Table.Head>
        {/if}
        {#each columns as column (column.key)}
          {#if column.sortable && onSort}
            <SortableHead
              label={column.label}
              sorted={sort?.key === column.key ? sort.dir : false}
              onSort={() => onSort(column.key)}
            />
          {:else}
            <Table.Head class={column.end ? "text-end" : undefined}>{column.label}</Table.Head>
          {/if}
        {/each}
      </Table.Row>
    </Table.Header>
    <Table.Body>
      {#if status === "pending"}
        <Skeleton shape="table-rows" rows={5} columns={columns.map(() => "w-24")} />
      {:else if status === "error"}
        <TableStateRow colSpan={span}>
          <ErrorState size="section" title={errorTitle ?? emptyText} retry={Boolean(onRetry)} onRetry={() => onRetry?.()} />
        </TableStateRow>
      {:else if rows.length === 0}
        <TableStateRow colSpan={span}>
          <EmptyState size="inline" title={emptyText} />
        </TableStateRow>
      {:else}
        {#each rows as row (row.id)}
          <Table.Row>
            {#if selected}
              <Table.Cell>
                <RowCheckbox
                  label={admin_table_select_row()}
                  checked={selected.has(row.id)}
                  onCheckedChange={(checked) => setRow(row.id, checked)}
                />
              </Table.Cell>
            {/if}
            {#each columns as column (column.key)}
              <Table.Cell class={column.end ? "text-end" : undefined}>{@render cell(row, column.key)}</Table.Cell>
            {/each}
          </Table.Row>
        {/each}
      {/if}
    </Table.Body>
  </Table.Root>
</AppTableFrame>
