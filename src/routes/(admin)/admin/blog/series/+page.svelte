<script lang="ts">
  import { admin_series_create_title } from "#lib/paraglide/messages/admin_series_create_title.js";
  import { admin_series_delete_body } from "#lib/paraglide/messages/admin_series_delete_body.js";
  import { admin_series_delete_failed } from "#lib/paraglide/messages/admin_series_delete_failed.js";
  import { admin_series_delete_title } from "#lib/paraglide/messages/admin_series_delete_title.js";
  import { admin_series_edit_title } from "#lib/paraglide/messages/admin_series_edit_title.js";
  import { admin_series_empty } from "#lib/paraglide/messages/admin_series_empty.js";
  import { admin_series_load_failed } from "#lib/paraglide/messages/admin_series_load_failed.js";
  import { admin_series_new } from "#lib/paraglide/messages/admin_series_new.js";
  import { admin_series_save_failed } from "#lib/paraglide/messages/admin_series_save_failed.js";
  import { admin_series_search } from "#lib/paraglide/messages/admin_series_search.js";
  import { admin_series_title } from "#lib/paraglide/messages/admin_series_title.js";
  import { createSeriesSchema, updateSeriesSchema } from "#lib/domains/blog/contract.ts";
  import TaxonomyPage from "#src/routes/(admin)/_admin/taxonomy-page.svelte";

  const copy = $derived({
    title: admin_series_title(),
    create: admin_series_new(),
    createTitle: admin_series_create_title(),
    editTitle: admin_series_edit_title(),
    search: admin_series_search(),
    empty: admin_series_empty(),
    loadFailed: admin_series_load_failed(),
    saveFailed: admin_series_save_failed(),
    deleteTitle: admin_series_delete_title(),
    deleteBody: admin_series_delete_body(),
    deleteFailed: admin_series_delete_failed(),
  });
</script>

<TaxonomyPage kind="series" createSchema={createSeriesSchema} updateSchema={updateSeriesSchema} {copy} />
