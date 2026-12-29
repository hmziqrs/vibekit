<script lang="ts">
  let { codes }: { codes: string[] } = $props();
</script>

<div class="grid grid-cols-2 gap-2">
  {#each codes as code (code)}
    <code dir="ltr">{code}</code>
  {/each}
</div>
