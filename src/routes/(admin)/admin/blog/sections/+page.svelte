<script lang="ts">
  import ConfirmDialog from '$lib/components/confirm-dialog.svelte'
  import DataTable from '$lib/components/data-table.svelte'
  import SearchInput from '$lib/components/search-input.svelte'
  import { createQuery } from '@tanstack/svelte-query'
  import { createSectionSchema, updateSectionSchema } from '$lib/validators/blog'

  interface SectionRow {
    description: string | null
    id: string
    name: string
    postCount: number
    slug: string
    sortOrder: number
  }

  let search = $state('')
  let searchDebounced = $state('')
  let selectedIds = $state<Set<string>>(new Set())
  let deleteTarget = $state<SectionRow | null>(null)
  let showConfirmDialog = $state(false)
  let showCreateForm = $state(false)
  let editingSection = $state<SectionRow | null>(null)

  let newName = $state('')
  let newSlug = $state('')
  let newDescription = $state('')
  let newSortOrder = $state(0)
  let formError = $state('')
  let formSaving = $state(false)
  let mutationError = $state('')

  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  $effect(() => {
    const q = search
    if (debounceTimer) clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      searchDebounced = q
    }, 300)
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer)
    }
  })

  const sectionsQuery = createQuery(() => ({
    queryFn: async () => {
      const res = await fetch('/api/blog/sections')
      if (!res.ok) throw new Error('Failed to fetch sections')
      return (await res.json()) as { sections: SectionRow[] }
    },
    queryKey: ['admin', 'sections', { q: searchDebounced }],
    retry: 1,
  }))

  let filteredSections = $derived(
    searchDebounced
      ? (sectionsQuery.data?.sections ?? []).filter(
          (s) =>
            s.name.toLowerCase().includes(searchDebounced.toLowerCase()) ||
            s.slug.toLowerCase().includes(searchDebounced.toLowerCase()),
        )
      : (sectionsQuery.data?.sections ?? []),
  )

  const columns = [
    { class: 'min-w-[200px]', key: 'name', label: 'Name', sortable: true },
    { class: 'min-w-[140px]', key: 'slug', label: 'Slug', sortable: true },
    { class: 'w-[80px]', key: 'sortOrder', label: 'Order', sortable: true },
    { class: 'w-[100px]', key: 'postCount', label: 'Posts', sortable: true },
    { class: 'min-w-[200px]', key: 'description', label: 'Description' },
    { class: 'w-[160px]', key: 'actions', label: '' },
  ]

  function generateSlug() {
    newSlug = newName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  }

  function resetForm() {
    newName = ''
    newSlug = ''
    newDescription = ''
    newSortOrder = 0
    formError = ''
    showCreateForm = false
    editingSection = null
  }

  function startEdit(section: SectionRow) {
    editingSection = section
    newName = section.name
    newSlug = section.slug
    newDescription = section.description ?? ''
    newSortOrder = section.sortOrder
    formError = ''
    showCreateForm = true
  }

  async function handleCreateOrUpdate() {
    formError = ''
    const schema = editingSection ? updateSectionSchema : createSectionSchema
    const payload = {
      description: newDescription || null,
      name: newName,
      slug: newSlug,
      sortOrder: newSortOrder,
    }

    const result = schema.safeParse(payload)
    if (!result.success) {
      formError = result.error.issues.map((i) => i.message).join(', ')
      return
    }

    formSaving = true
    try {
      const res = editingSection
        ? await fetch(`/api/blog/sections/${editingSection.id}`, {
            body: JSON.stringify(payload),
            headers: { 'Content-Type': 'application/json' },
            method: 'PATCH',
          })
        : await fetch('/api/blog/sections', {
            body: JSON.stringify(payload),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          })

      if (!res.ok) {
        const data = (await res.json()) as { error?: string }
        formError = data.error ?? 'Failed to save section'
        formSaving = false
        return
      }

      resetForm()
      sectionsQuery.refetch()
    } catch {
      formError = 'Network error'
    } finally {
      formSaving = false
    }
  }

  async function deleteSection() {
    if (!deleteTarget) return
    mutationError = ''
    try {
      const res = await fetch(`/api/blog/sections/${deleteTarget.id}`, { method: 'DELETE' })
      if (res.ok) {
        deleteTarget = null
        showConfirmDialog = false
        sectionsQuery.refetch()
      } else {
        const data = (await res.json()) as { error?: string }
        mutationError = data.error ?? 'Failed to delete section. Please try again.'
      }
    } catch {
      mutationError = 'Network error. Please try again.'
    }
  }

  function handleSort(_key: string, _dir: 'asc' | 'desc') {
    // Client-side sorting handled by filteredSections
  }
</script>

<ConfirmDialog
  bind:open={showConfirmDialog}
  title="Delete Section"
  message="Delete this section? Posts keep their content — the section is simply unset on them."
  confirmLabel="Delete"
  variant="danger"
  onConfirm={deleteSection}
/>

{#if mutationError}
  <p class="mt-4 text-[12px] text-destructive">{mutationError}</p>
{/if}

<div class="flex items-center justify-between">
  <div class="flex items-center gap-3">
    <a
      href="/admin/blog"
      class="text-[13px] text-text-muted hover:text-text-primary"
    >
      Back to posts
    </a>
    <button
      onclick={() => {
        if (showCreateForm) {
          resetForm()
        } else {
          resetForm()
          showCreateForm = true
        }
      }}
      class="rounded-lg bg-brand px-4 py-2 text-[13px] font-semibold text-brand-foreground transition-all hover:bg-brand-hover"
    >
      {showCreateForm ? 'Cancel' : 'New Section'}
    </button>
  </div>
</div>

{#if showCreateForm}
  <form
    onsubmit={(e) => {
      e.preventDefault()
      handleCreateOrUpdate()
    }}
    class="mt-6 rounded-lg border border-border bg-surface p-5"
  >
    <h2 class="mb-4 text-sm font-semibold text-text-primary">
      {editingSection ? 'Edit Section' : 'Create Section'}
    </h2>
    {#if formError}
      <p class="mb-3 rounded-lg bg-destructive/10 px-3 py-2 text-[12px] text-destructive">{formError}</p>
    {/if}
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
      <div class="flex-1">
        <label for="section-name" class="mb-1 block text-[12px] font-medium text-text-secondary"
          >Name</label
        >
        <input
          id="section-name"
          bind:value={newName}
          oninput={generateSlug}
          class="w-full rounded-lg border border-border bg-input px-3 py-2 text-[13px] text-text-primary focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
        />
      </div>
      <div class="flex-1">
        <label for="section-slug" class="mb-1 block text-[12px] font-medium text-text-secondary"
          >Slug</label
        >
        <input
          id="section-slug"
          bind:value={newSlug}
          class="w-full rounded-lg border border-border bg-input px-3 py-2 text-[13px] text-text-primary focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
        />
      </div>
      <div class="flex-1">
        <label
          for="section-description"
          class="mb-1 block text-[12px] font-medium text-text-secondary">Description</label
        >
        <input
          id="section-description"
          bind:value={newDescription}
          class="w-full rounded-lg border border-border bg-input px-3 py-2 text-[13px] text-text-primary focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
        />
      </div>
      <div class="w-[100px]">
        <label for="section-order" class="mb-1 block text-[12px] font-medium text-text-secondary"
          >Order</label
        >
        <input
          id="section-order"
          bind:value={newSortOrder}
          type="number"
          min="0"
          class="w-full rounded-lg border border-border bg-input px-3 py-2 text-[13px] text-text-primary focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
        />
      </div>
      <button
        type="submit"
        disabled={formSaving}
        class="mt-5 shrink-0 rounded-lg bg-brand px-4 py-2 text-[13px] font-semibold text-brand-foreground transition-all hover:bg-brand-hover disabled:opacity-50"
      >
        {formSaving ? 'Saving...' : editingSection ? 'Update' : 'Create'}
      </button>
    </div>
  </form>
{/if}

<div class="mt-6 flex items-center gap-3">
  <div class="flex-1 max-w-xs">
    <SearchInput bind:value={search} placeholder="Search sections..." />
  </div>
</div>

<div class="mt-4">
  <DataTable
    {columns}
    rows={filteredSections}
    loading={sectionsQuery.isPending}
    {selectedIds}
    onSelectionChange={(ids) => (selectedIds = ids)}
    sortKey="sortOrder"
    sortDir="asc"
    onSort={handleSort}
    error={sectionsQuery.error ? 'Failed to load sections.' : ''}
    onRetry={() => sectionsQuery.refetch()}
    emptyMessage="No sections yet. Create your first section!"
  >
    {#snippet children({ row, columnKey })}
      {#if columnKey === 'name'}
        <span class="truncate font-medium">{row.name}</span>
      {:else if columnKey === 'slug'}
        <span class="text-text-muted">/blog/section/{row.slug}</span>
      {:else if columnKey === 'sortOrder'}
        <span class="text-text-muted">{row.sortOrder}</span>
      {:else if columnKey === 'postCount'}
        <span class="text-text-muted">{row.postCount}</span>
      {:else if columnKey === 'description'}
        <span class="line-clamp-1 text-text-muted">{row.description ?? '—'}</span>
      {:else if columnKey === 'actions'}
        <div class="flex items-center gap-2">
          <button
            class="rounded-lg border border-border px-3 py-1 text-[12px] font-medium text-text-muted hover:bg-surface hover:text-text-primary"
            onclick={() => startEdit(row)}
          >
            Edit
          </button>
          <button
            class="rounded-lg border border-destructive/30 px-3 py-1 text-[12px] font-medium text-destructive hover:bg-destructive/10"
            onclick={() => {
              deleteTarget = row
              showConfirmDialog = true
            }}
          >
            Delete
          </button>
        </div>
      {/if}
    {/snippet}
  </DataTable>
</div>
