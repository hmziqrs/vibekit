<script lang="ts">
  import AuthLayout from "@hmziqrs/brand-svelte/blocks/app/auth-layout/auth-layout.svelte";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import type { Snippet } from "svelte";

  let { title, description, children }: { title: string; description?: string; children: Snippet } = $props();
</script>

{#snippet brand()}{/snippet}

<AuthLayout variant="centered" class="min-h-0" {brand} {title} description={description ?? ""}>
  <Card.Root>
    <Card.Content class="flex flex-col gap-4">
      {@render children()}
    </Card.Content>
  </Card.Root>
</AuthLayout>
