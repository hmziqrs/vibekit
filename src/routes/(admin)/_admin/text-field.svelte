<script lang="ts">
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Label } from "@hmziqrs/brand-svelte/ui/label";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";
  import type { HTMLInputAttributes } from "svelte/elements";

  interface Props {
    label: string;
    value: string | number;
    id?: string;
    type?: Exclude<HTMLInputAttributes["type"], "file" | null>;
    placeholder?: string;
    error?: string | undefined;
    multiline?: boolean;
    disabled?: boolean;
    min?: number | string;
    max?: number | string;
    maxlength?: number;
    oninput?: () => void;
  }

  const uid = $props.id();
  let { label, value = $bindable(), id = uid, error, multiline = false, type = "text", ...rest }: Props = $props();
  const errorId = $derived(`${id}-error`);
  const described = $derived({ "aria-invalid": Boolean(error), "aria-describedby": error ? errorId : undefined });
</script>

<div class="flex flex-col gap-2">
  <Label for={id}>{label}</Label>
  {#if multiline}
    <Textarea {id} bind:value {...described} {...rest} />
  {:else}
    <Input {id} {type} bind:value {...described} {...rest} />
  {/if}
  {#if error}
    <p id={errorId} class="text-destructive text-sm">{error}</p>
  {/if}
</div>
