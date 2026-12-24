<script lang="ts">
  import * as Field from "@hmziqrs/brand-svelte/ui/field";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";
  import { Textarea } from "@hmziqrs/brand-svelte/ui/textarea";
  import type { StandardSchemaV1Issue } from "@tanstack/form-core";
  import type { HTMLInputAttributes } from "svelte/elements";

  import { getFieldError } from "#lib/validation.ts";

  interface FieldLike {
    name: string | number | symbol;
    handleBlur: () => void;
    handleChange: (value: unknown) => void;
    state: {
      value: unknown;
      meta: { errors: StandardSchemaV1Issue[] };
    };
  }

  type FieldType = Exclude<HTMLInputAttributes["type"], null | undefined | "file"> | "textarea";

  const {
    field,
    label,
    type = "text",
    placeholder,
    autocomplete,
    rows,
    maxlength,
  }: {
    field: FieldLike;
    label: string;
    type?: FieldType;
    placeholder?: string;
    autocomplete?: HTMLInputAttributes["autocomplete"];
    rows?: number;
    maxlength?: number;
  } = $props();

  const id = $derived(String(field.name));
  const value = $derived(field.state.value as string | number | null | undefined);
  const invalid = $derived(field.state.meta.errors.length > 0);
  const describedBy = $derived(invalid ? `${id}-error` : undefined);

  function change(event: Event & { currentTarget: EventTarget & (HTMLInputElement | HTMLTextAreaElement) }) {
    field.handleChange(event.currentTarget.value);
  }
</script>

<Field.Field data-invalid={invalid || undefined}>
  <Field.Label for={id}>{label}</Field.Label>
  {#if type === "textarea"}
    <Textarea
      {id}
      {placeholder}
      {rows}
      {maxlength}
      {value}
      oninput={change}
      onblur={field.handleBlur}
      aria-invalid={invalid ? "true" : "false"}
      aria-describedby={describedBy}
    />
  {:else}
    <Input
      {id}
      {type}
      {placeholder}
      {maxlength}
      {autocomplete}
      {value}
      oninput={change}
      onblur={field.handleBlur}
      aria-invalid={invalid ? "true" : "false"}
      aria-describedby={describedBy}
    />
  {/if}
  {#if invalid}
    <Field.Error id={describedBy}>{getFieldError(field.state.meta.errors)}</Field.Error>
  {/if}
</Field.Field>
