import { formatDate } from "#lib/i18n.svelte.ts";
import { time_days_ago } from "#lib/paraglide/messages/time_days_ago.js";
import { time_hours_ago } from "#lib/paraglide/messages/time_hours_ago.js";
import { time_just_now } from "#lib/paraglide/messages/time_just_now.js";
import { time_minutes_ago } from "#lib/paraglide/messages/time_minutes_ago.js";

export function formatTimeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return time_just_now();
  if (minutes < 60) return time_minutes_ago({ count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return time_hours_ago({ count: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return time_days_ago({ count: days });
  return formatDate(dateStr);
}

export function notificationTypeColor(type: string): string {
  switch (type) {
    case "success": {
      return "text-success";
    }
    case "warning": {
      return "text-warning";
    }
    case "error": {
      return "text-destructive";
    }
    default: {
      return "text-brand";
    }
  }
}
