import { role_admin } from "#lib/paraglide/messages/role_admin.js";
import { role_lead } from "#lib/paraglide/messages/role_lead.js";
import { role_member } from "#lib/paraglide/messages/role_member.js";
import { role_owner } from "#lib/paraglide/messages/role_owner.js";
import { role_user } from "#lib/paraglide/messages/role_user.js";
import { role_viewer } from "#lib/paraglide/messages/role_viewer.js";
import { status_active } from "#lib/paraglide/messages/status_active.js";
import { status_archived } from "#lib/paraglide/messages/status_archived.js";
import { status_canceled } from "#lib/paraglide/messages/status_canceled.js";
import { status_disconnected } from "#lib/paraglide/messages/status_disconnected.js";
import { status_error } from "#lib/paraglide/messages/status_error.js";
import { status_expired } from "#lib/paraglide/messages/status_expired.js";
import { status_failed } from "#lib/paraglide/messages/status_failed.js";
import { status_open } from "#lib/paraglide/messages/status_open.js";
import { status_paid } from "#lib/paraglide/messages/status_paid.js";
import { status_past_due } from "#lib/paraglide/messages/status_past_due.js";
import { status_paused } from "#lib/paraglide/messages/status_paused.js";
import { status_pending } from "#lib/paraglide/messages/status_pending.js";
import { status_refunding } from "#lib/paraglide/messages/status_refunding.js";
import { status_refunded } from "#lib/paraglide/messages/status_refunded.js";
import { status_retrying } from "#lib/paraglide/messages/status_retrying.js";
import { status_success } from "#lib/paraglide/messages/status_success.js";
import { status_trialing } from "#lib/paraglide/messages/status_trialing.js";
import { status_void } from "#lib/paraglide/messages/status_void.js";
export function roleLabel(role: string): string {
  const labels: Record<string, () => string> = {
    owner: () => role_owner(),
    admin: () => role_admin(),
    member: () => role_member(),
    viewer: () => role_viewer(),
    lead: () => role_lead(),
    user: () => role_user(),
  };
  return labels[role]?.() ?? role;
}

export function statusLabel(status: string): string {
  const labels: Record<string, () => string> = {
    active: () => status_active(),
    archived: () => status_archived(),
    trialing: () => status_trialing(),
    canceled: () => status_canceled(),
    past_due: () => status_past_due(),
    paused: () => status_paused(),
    disconnected: () => status_disconnected(),
    error: () => status_error(),
    expired: () => status_expired(),
    success: () => status_success(),
    failed: () => status_failed(),
    pending: () => status_pending(),
    retrying: () => status_retrying(),
    paid: () => status_paid(),
    open: () => status_open(),
    void: () => status_void(),
    refunded: () => status_refunded(),
    refunding: () => status_refunding(),
  };
  return labels[status]?.() ?? status;
}

export function statusTone(status: string): "success" | "warning" | "destructive" | "info" | "brand" | undefined {
  if (["active", "success", "paid"].includes(status)) return "success";
  if (["past_due", "pending", "expired", "paused"].includes(status)) return "warning";
  if (["canceled", "failed", "error"].includes(status)) return "destructive";
  if (status === "retrying" || status === "refunding") return "info";
  return status === "trialing" ? "brand" : undefined;
}
