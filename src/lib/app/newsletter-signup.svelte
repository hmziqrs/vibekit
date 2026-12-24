<script lang="ts">
  import Section from "@hmziqrs/brand-svelte/blocks/site/section.svelte";
  import NewsletterForm from "@hmziqrs/brand-svelte/components/newsletter-form.svelte";

  import { blog_newsletter_title } from "#lib/paraglide/messages/blog_newsletter_title.js";
</script>

<Section title={blog_newsletter_title()} rule pad="section">
  <NewsletterForm config={{ action: "/api/newsletter/subscribe", mode: "json" }}>
    {#snippet noteContent()}
      <input type="hidden" name="source" value="footer" />
    {/snippet}
  </NewsletterForm>
</Section>
