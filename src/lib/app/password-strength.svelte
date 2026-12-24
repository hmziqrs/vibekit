<script lang="ts">
  import { password_level_fair } from "#lib/paraglide/messages/password_level_fair.js";
  import { password_level_good } from "#lib/paraglide/messages/password_level_good.js";
  import { password_level_strong } from "#lib/paraglide/messages/password_level_strong.js";
  import { password_level_very_weak } from "#lib/paraglide/messages/password_level_very_weak.js";
  import { password_level_weak } from "#lib/paraglide/messages/password_level_weak.js";
  import { password_strength_label } from "#lib/paraglide/messages/password_strength_label.js";
  import { password_tip_common } from "#lib/paraglide/messages/password_tip_common.js";
  import { password_tip_length } from "#lib/paraglide/messages/password_tip_length.js";
  import { password_tip_lowercase } from "#lib/paraglide/messages/password_tip_lowercase.js";
  import { password_tip_number } from "#lib/paraglide/messages/password_tip_number.js";
  import { password_tip_repeated } from "#lib/paraglide/messages/password_tip_repeated.js";
  import { password_tip_sequential } from "#lib/paraglide/messages/password_tip_sequential.js";
  import { password_tip_special } from "#lib/paraglide/messages/password_tip_special.js";
  import { password_tip_uppercase } from "#lib/paraglide/messages/password_tip_uppercase.js";
  import { getPasswordStrength, getPasswordStrengthBarColor, getPasswordStrengthColor } from "#lib/password-strength.ts";

  let { password = "", tips: showTips = true }: { password?: string; tips?: boolean } = $props();

  const BARS = [0, 1, 2, 3, 4];
  const levels = [password_level_very_weak, password_level_weak, password_level_fair, password_level_good, password_level_strong];
  const tips: Record<string, () => string> = {
    "Use at least 8 characters": password_tip_length,
    "Add a lowercase letter": password_tip_lowercase,
    "Add an uppercase letter": password_tip_uppercase,
    "Add a number": password_tip_number,
    "Add a special character": password_tip_special,
    "Avoid common passwords": password_tip_common,
    "Avoid repeated characters": password_tip_repeated,
    "Avoid sequential characters": password_tip_sequential,
  };

  const result = $derived(getPasswordStrength(password));
  const level = $derived(levels[result.score]?.() ?? "");
</script>

{#if password}
  <div class="flex flex-col gap-2">
    <div
      class="flex gap-1"
      role="meter"
      aria-label={password_strength_label()}
      aria-valuemin={0}
      aria-valuemax={4}
      aria-valuenow={result.score}
      aria-valuetext={level}
    >
      {#each BARS as bar (bar)}
        <span class="h-1 flex-1 rounded-full {bar <= result.score ? getPasswordStrengthBarColor(result.score) : 'bg-muted'}"></span>
      {/each}
    </div>
    <p class="text-sm font-medium {getPasswordStrengthColor(result.score)}">{level}</p>
    {#if showTips && result.feedback.length > 0}
      <ul class="flex flex-col gap-1">
        {#each result.feedback as tip (tip)}
          <li class="text-sm text-muted-foreground">{tips[tip]?.() ?? tip}</li>
        {/each}
      </ul>
    {/if}
  </div>
{/if}
