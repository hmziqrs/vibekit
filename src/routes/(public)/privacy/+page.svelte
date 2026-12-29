<script lang="ts">
  import { openConsent } from "@hmziqrs/brand-core/consent";
  import LegalPage from "@hmziqrs/brand-svelte/blocks/content/legal-page.svelte";
  import Container from "@hmziqrs/brand-svelte/blocks/site/container.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { PUBLIC_FIREBASE_CONFIG } from "$app/env/public";
  import { CHOICES_KEY } from "#lib/consent.svelte.ts";
  import { legal_documents_label } from "#lib/paraglide/messages/legal_documents_label.js";
  import { legal_close_contact } from "#lib/paraglide/messages/legal_close_contact.js";
  import { privacy_analytics_body } from "#lib/paraglide/messages/privacy_analytics_body.js";
  import { privacy_analytics_change } from "#lib/paraglide/messages/privacy_analytics_change.js";
  import { privacy_analytics_choice } from "#lib/paraglide/messages/privacy_analytics_choice.js";
  import { privacy_analytics_title } from "#lib/paraglide/messages/privacy_analytics_title.js";
  import { privacy_collect_body } from "#lib/paraglide/messages/privacy_collect_body.js";
  import { privacy_collect_title } from "#lib/paraglide/messages/privacy_collect_title.js";
  import { privacy_contact_body } from "#lib/paraglide/messages/privacy_contact_body.js";
  import { privacy_contact_title } from "#lib/paraglide/messages/privacy_contact_title.js";
  import { privacy_data_stored } from "#lib/paraglide/messages/privacy_data_stored.js";
  import { privacy_export_body } from "#lib/paraglide/messages/privacy_export_body.js";
  import { privacy_export_title } from "#lib/paraglide/messages/privacy_export_title.js";
  import { privacy_protect_body } from "#lib/paraglide/messages/privacy_protect_body.js";
  import { privacy_protect_title } from "#lib/paraglide/messages/privacy_protect_title.js";
  import { privacy_retain_deactivate } from "#lib/paraglide/messages/privacy_retain_deactivate.js";
  import { privacy_retain_delete } from "#lib/paraglide/messages/privacy_retain_delete.js";
  import { privacy_retain_title } from "#lib/paraglide/messages/privacy_retain_title.js";
  import { privacy_title_accent } from "#lib/paraglide/messages/privacy_title_accent.js";
  import { privacy_title_start } from "#lib/paraglide/messages/privacy_title_start.js";
  import { privacy_use_body } from "#lib/paraglide/messages/privacy_use_body.js";
  import { privacy_use_title } from "#lib/paraglide/messages/privacy_use_title.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const docs = $derived([
    {
      id: "privacy",
      tab: privacy_title_accent(),
      title: [privacy_title_start(), privacy_title_accent()] as [string, string],
      updated: "2026-12",
      short: "",
      sections: [
        { id: "information-collection", title: privacy_collect_title(), blocks: [["p", privacy_collect_body()] as const, ["p", privacy_data_stored()] as const] },
        { id: "use-of-information", title: privacy_use_title(), blocks: [["p", privacy_use_body()] as const] },
        { id: "analytics", title: privacy_analytics_title(), blocks: [["p", privacy_analytics_body()] as const, ["p", privacy_analytics_choice()] as const] },
        { id: "data-protection", title: privacy_protect_title(), blocks: [["p", privacy_protect_body()] as const] },
        { id: "contact", title: privacy_contact_title(), blocks: [["p", privacy_contact_body()] as const] },
        { id: "data-portability", title: privacy_export_title(), blocks: [["p", privacy_export_body()] as const] },
        { id: "data-retention", title: privacy_retain_title(), blocks: [["p", privacy_retain_delete()] as const, ["p", privacy_retain_deactivate()] as const] },
      ],
      other: "",
      history: "",
      close: { label: legal_close_contact(), href: localizeHref("/contact") },
    },
  ]);
</script>

<LegalPage {docs} labels={{ documents: legal_documents_label() }} />
{#if PUBLIC_FIREBASE_CONFIG}
  <Container>
    <Button variant="outline" onclick={() => openConsent(CHOICES_KEY)}>{privacy_analytics_change()}</Button>
  </Container>
{/if}
