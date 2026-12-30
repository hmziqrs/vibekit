<script lang="ts">
  import { openConsent } from "@hmziqrs/brand-core/consent";
  import LegalPage from "@hmziqrs/brand-svelte/blocks/content/legal-page.svelte";
  import Container from "@hmziqrs/brand-svelte/blocks/site/container.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";

  import { PUBLIC_FIREBASE_CONFIG } from "$app/env/public";
  import { CHOICES_KEY } from "#lib/consent.svelte.ts";
  import { privacyDocument } from "#lib/domains/site-index/legal.ts";
  import { legal_documents_label } from "#lib/paraglide/messages/legal_documents_label.js";
  import { privacy_analytics_change } from "#lib/paraglide/messages/privacy_analytics_change.js";

  const docs = $derived([privacyDocument()]);
</script>

<LegalPage {docs} labels={{ documents: legal_documents_label() }} />
{#if PUBLIC_FIREBASE_CONFIG}
  <Container>
    <Button variant="outline" onclick={() => openConsent(CHOICES_KEY)}>{privacy_analytics_change()}</Button>
  </Container>
{/if}
