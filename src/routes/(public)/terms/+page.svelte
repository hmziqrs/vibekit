<script lang="ts">
  import LegalDocument from "@hmziqrs/brand-svelte/blocks/content/legal-document.svelte";
  import { toLegalDocument } from "@hmziqrs/brand-core/legal-page";

  import { termsDocument } from "#lib/domains/site-index/legal.ts";
  import { terms_version_note } from "#lib/paraglide/messages/terms_version_note.js";

  const { data } = $props();

  const doc = $derived(toLegalDocument(termsDocument()));
</script>

<LegalDocument {doc} note={terms_version_note({ version: data.version })} />
