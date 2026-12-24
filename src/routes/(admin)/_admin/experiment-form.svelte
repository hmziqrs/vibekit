<script lang="ts">
  import { admin_common_creating } from "#lib/paraglide/messages/admin_common_creating.js";
  import { admin_common_description } from "#lib/paraglide/messages/admin_common_description.js";
  import { admin_experiments_add_variant } from "#lib/paraglide/messages/admin_experiments_add_variant.js";
  import { admin_experiments_control } from "#lib/paraglide/messages/admin_experiments_control.js";
  import { admin_experiments_create } from "#lib/paraglide/messages/admin_experiments_create.js";
  import { admin_experiments_create_failed } from "#lib/paraglide/messages/admin_experiments_create_failed.js";
  import { admin_experiments_key_label } from "#lib/paraglide/messages/admin_experiments_key_label.js";
  import { admin_experiments_metric_label } from "#lib/paraglide/messages/admin_experiments_metric_label.js";
  import { admin_experiments_name_label } from "#lib/paraglide/messages/admin_experiments_name_label.js";
  import { admin_experiments_new } from "#lib/paraglide/messages/admin_experiments_new.js";
  import { admin_experiments_remove } from "#lib/paraglide/messages/admin_experiments_remove.js";
  import { admin_experiments_traffic } from "#lib/paraglide/messages/admin_experiments_traffic.js";
  import { admin_experiments_variant_name } from "#lib/paraglide/messages/admin_experiments_variant_name.js";
  import { admin_experiments_variants } from "#lib/paraglide/messages/admin_experiments_variants.js";
  import Notice from "@hmziqrs/brand-svelte/components/notice.svelte";
  import Tag from "@hmziqrs/brand-svelte/components/tag.svelte";
  import { Button } from "@hmziqrs/brand-svelte/ui/button";
  import * as Card from "@hmziqrs/brand-svelte/ui/card";
  import { Input } from "@hmziqrs/brand-svelte/ui/input";

  import { attempt, send } from "#src/routes/(admin)/_admin/api.ts";
  import TextField from "#src/routes/(admin)/_admin/text-field.svelte";
  import { addVariant, defaultVariants, splitEvenly } from "#src/routes/(admin)/_admin/variants.ts";

  let { onCreated }: { onCreated: () => void } = $props();

  let key = $state("");
  let name = $state("");
  let targetMetric = $state("conversion_rate");
  let description = $state("");
  let variants = $state(defaultVariants());
  let creating = $state(false);
  let error = $state("");

  async function create(event: SubmitEvent) {
    event.preventDefault();
    creating = true;
    error = await attempt(async () => {
      await send("/api/admin/experiments", "POST", admin_experiments_create_failed(), {
        description: description || undefined,
        key,
        name,
        targetMetric,
        variants: variants.map((variant) => ({
          ...variant,
          trafficPercentage: Number(variant.trafficPercentage),
          payload: JSON.parse(variant.payload || "{}") as unknown,
        })),
      });
      onCreated();
    });
    creating = false;
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title>{admin_experiments_new()}</Card.Title>
  </Card.Header>
  <Card.Content>
    <form onsubmit={create} class="flex flex-col gap-4">
      {#if error}
        <Notice tone="destructive" title={error} />
      {/if}
      <div class="grid gap-4 md:grid-cols-2">
        <TextField id="experiment-key" label={admin_experiments_key_label()} bind:value={key} />
        <TextField id="experiment-name" label={admin_experiments_name_label()} bind:value={name} />
        <TextField id="experiment-target-metric" label={admin_experiments_metric_label()} bind:value={targetMetric} />
        <TextField id="experiment-description" label={admin_common_description()} bind:value={description} />
      </div>
      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-medium">{admin_experiments_variants()}</legend>
        {#each variants as variant, index (index)}
          <div class="flex items-center gap-2">
            <Input class="w-48" aria-label={admin_experiments_variant_name()} bind:value={variant.name} />
            <Input
              class="w-24"
              type="number"
              min="1"
              max="100"
              aria-label={admin_experiments_traffic()}
              bind:value={variant.trafficPercentage}
            />
            <span class="text-muted-foreground text-sm">%</span>
            {#if variant.isControl}
              <Tag variant="outline">{admin_experiments_control()}</Tag>
            {:else}
              <Button
                variant="ghost"
                size="sm"
                disabled={variants.length <= 2}
                onclick={() => (variants = splitEvenly(variants.filter((_, i) => i !== index)))}
              >
                {admin_experiments_remove()}
              </Button>
            {/if}
          </div>
        {/each}
        <Button variant="outline" size="sm" class="self-start" onclick={() => (variants = addVariant(variants))}>
          {admin_experiments_add_variant()}
        </Button>
      </fieldset>
      <Button type="submit" class="self-start" disabled={creating || !key || !name}>
        {creating ? admin_common_creating() : admin_experiments_create()}
      </Button>
    </form>
  </Card.Content>
</Card.Root>
