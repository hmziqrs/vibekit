<script lang="ts">
  import LegalDocument from "@hmziqrs/brand-svelte/blocks/content/legal-document.svelte";
  import { toLegalDocument } from "@hmziqrs/brand-core/legal-page";

  import { legal_close_contact } from "#lib/paraglide/messages/legal_close_contact.js";
  import { terms_accept_body } from "#lib/paraglide/messages/terms_accept_body.js";
  import { terms_accept_title } from "#lib/paraglide/messages/terms_accept_title.js";
  import { terms_contact_body } from "#lib/paraglide/messages/terms_contact_body.js";
  import { terms_contact_title } from "#lib/paraglide/messages/terms_contact_title.js";
  import { terms_liability_body } from "#lib/paraglide/messages/terms_liability_body.js";
  import { terms_liability_title } from "#lib/paraglide/messages/terms_liability_title.js";
  import { terms_service_body } from "#lib/paraglide/messages/terms_service_body.js";
  import { terms_service_title } from "#lib/paraglide/messages/terms_service_title.js";
  import { terms_title_accent } from "#lib/paraglide/messages/terms_title_accent.js";
  import { terms_title_start } from "#lib/paraglide/messages/terms_title_start.js";
  import { terms_user_body } from "#lib/paraglide/messages/terms_user_body.js";
  import { terms_user_title } from "#lib/paraglide/messages/terms_user_title.js";
  import { terms_version_note } from "#lib/paraglide/messages/terms_version_note.js";
  import { localizeHref } from "#lib/paraglide/runtime.js";

  const { data } = $props();

  const doc = $derived(
    toLegalDocument({
      id: "terms",
      tab: terms_title_accent(),
      title: [terms_title_start(), terms_title_accent()] as [string, string],
      updated: "2026-05",
      short: "",
      sections: [
        { id: "acceptance", title: terms_accept_title(), blocks: [["p", terms_accept_body()] as const] },
        { id: "service-description", title: terms_service_title(), blocks: [["p", terms_service_body()] as const] },
        { id: "user-responsibilities", title: terms_user_title(), blocks: [["p", terms_user_body()] as const] },
        { id: "limitation-of-liability", title: terms_liability_title(), blocks: [["p", terms_liability_body()] as const] },
        { id: "contact", title: terms_contact_title(), blocks: [["p", terms_contact_body()] as const] },
      ],
      other: "",
      history: "",
      close: { label: legal_close_contact(), href: localizeHref("/contact") },
    }),
  );
</script>

<LegalDocument {doc} note={terms_version_note({ version: data.version })} />
