<script lang="ts">
  import { admin_section_create_title } from "#lib/paraglide/messages/admin_section_create_title.js";
  import { admin_section_delete_body } from "#lib/paraglide/messages/admin_section_delete_body.js";
  import { admin_section_delete_failed } from "#lib/paraglide/messages/admin_section_delete_failed.js";
  import { admin_section_delete_title } from "#lib/paraglide/messages/admin_section_delete_title.js";
  import { admin_section_edit_title } from "#lib/paraglide/messages/admin_section_edit_title.js";
  import { admin_section_empty } from "#lib/paraglide/messages/admin_section_empty.js";
  import { admin_section_load_failed } from "#lib/paraglide/messages/admin_section_load_failed.js";
  import { admin_section_new } from "#lib/paraglide/messages/admin_section_new.js";
  import { admin_section_save_failed } from "#lib/paraglide/messages/admin_section_save_failed.js";
  import { admin_section_search } from "#lib/paraglide/messages/admin_section_search.js";
  import { admin_section_title } from "#lib/paraglide/messages/admin_section_title.js";
  import { createSectionSchema, updateSectionSchema } from "#lib/domains/blog/contract.ts";
  import TaxonomyPage from "#src/routes/(admin)/_admin/taxonomy-page.svelte";

  const copy = $derived({
    title: admin_section_title(),
    create: admin_section_new(),
    createTitle: admin_section_create_title(),
    editTitle: admin_section_edit_title(),
    search: admin_section_search(),
    empty: admin_section_empty(),
    loadFailed: admin_section_load_failed(),
    saveFailed: admin_section_save_failed(),
    deleteTitle: admin_section_delete_title(),
    deleteBody: admin_section_delete_body(),
    deleteFailed: admin_section_delete_failed(),
  });
</script>

<TaxonomyPage kind="sections" ordered createSchema={createSectionSchema} updateSchema={updateSectionSchema} {copy} />
