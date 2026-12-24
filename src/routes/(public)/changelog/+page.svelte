<script lang="ts">
  import ReleaseTimelinePage from "@hmziqrs/brand-svelte/blocks/content/release-timeline-page.svelte";
  import { changelogPage } from "@hmziqrs/brand-core/changelog";

  import { changelog_title } from "#lib/paraglide/messages/changelog_title.js";
  import { changelog } from "#lib/release.ts";
</script>

<ReleaseTimelinePage {...changelogPage(changelog)} title={changelog_title()} />
