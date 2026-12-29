import type { NavGroup } from "@hmziqrs/brand-svelte/blocks/app/shell/types.js";
import ArrowLeft from "@lucide/svelte/icons/arrow-left";
import Bell from "@lucide/svelte/icons/bell";
import Building from "@lucide/svelte/icons/building-2";
import Clock from "@lucide/svelte/icons/clock";
import FileText from "@lucide/svelte/icons/file-text";
import Flag from "@lucide/svelte/icons/flag";
import FlaskConical from "@lucide/svelte/icons/flask-conical";
import Image from "@lucide/svelte/icons/image";
import Key from "@lucide/svelte/icons/key";
import LayoutDashboard from "@lucide/svelte/icons/layout-dashboard";
import Mail from "@lucide/svelte/icons/mail";
import Package from "@lucide/svelte/icons/package";
import Plug from "@lucide/svelte/icons/plug";
import Settings from "@lucide/svelte/icons/settings";
import Shield from "@lucide/svelte/icons/shield";
import UserIcon from "@lucide/svelte/icons/user";
import Users from "@lucide/svelte/icons/users";
import Webhook from "@lucide/svelte/icons/webhook";

import { nav_admin } from "#lib/paraglide/messages/nav_admin.js";
import { nav_admin_api_keys } from "#lib/paraglide/messages/nav_admin_api_keys.js";
import { nav_admin_audit } from "#lib/paraglide/messages/nav_admin_audit.js";
import { nav_admin_back_to_app } from "#lib/paraglide/messages/nav_admin_back_to_app.js";
import { nav_admin_blog } from "#lib/paraglide/messages/nav_admin_blog.js";
import { nav_admin_dashboard } from "#lib/paraglide/messages/nav_admin_dashboard.js";
import { nav_admin_experiments } from "#lib/paraglide/messages/nav_admin_experiments.js";
import { nav_admin_feature_flags } from "#lib/paraglide/messages/nav_admin_feature_flags.js";
import { nav_admin_integrations } from "#lib/paraglide/messages/nav_admin_integrations.js";
import { nav_admin_media } from "#lib/paraglide/messages/nav_admin_media.js";
import { nav_admin_moderation } from "#lib/paraglide/messages/nav_admin_moderation.js";
import { nav_admin_settings } from "#lib/paraglide/messages/nav_admin_settings.js";
import { nav_admin_users } from "#lib/paraglide/messages/nav_admin_users.js";
import { nav_admin_webhooks } from "#lib/paraglide/messages/nav_admin_webhooks.js";
import { nav_app_api_keys } from "#lib/paraglide/messages/nav_app_api_keys.js";
import { nav_app_dashboard } from "#lib/paraglide/messages/nav_app_dashboard.js";
import { nav_app_integrations } from "#lib/paraglide/messages/nav_app_integrations.js";
import { nav_app_invitations } from "#lib/paraglide/messages/nav_app_invitations.js";
import { nav_app_items } from "#lib/paraglide/messages/nav_app_items.js";
import { nav_app_notifications } from "#lib/paraglide/messages/nav_app_notifications.js";
import { nav_app_organizations } from "#lib/paraglide/messages/nav_app_organizations.js";
import { nav_app_profile } from "#lib/paraglide/messages/nav_app_profile.js";
import { nav_app_settings } from "#lib/paraglide/messages/nav_app_settings.js";
import { nav_app_webhooks } from "#lib/paraglide/messages/nav_app_webhooks.js";
import { localizeHref } from "#lib/paraglide/runtime.js";

export const localizedNav = (groups: NavGroup[]): NavGroup[] =>
  groups.map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item, href: localizeHref(item.href) })),
  }));

export function workspaceNav(user: { role?: string | null } | null | undefined): NavGroup[] {
  const workspace: NavGroup = {
    items: [
      { label: nav_app_dashboard(), href: "/app/dashboard", icon: LayoutDashboard },
      { label: nav_app_items(), href: "/app/items", icon: Package },
      { label: nav_app_notifications(), href: "/app/notifications", icon: Bell },
      { label: nav_app_organizations(), href: "/app/organizations", icon: Building },
      { label: nav_app_invitations(), href: "/app/invitations", icon: Mail },
      { label: nav_app_profile(), href: "/app/profile", icon: UserIcon },
      { label: nav_app_settings(), href: "/app/settings", icon: Settings, exact: true },
      { label: nav_app_api_keys(), href: "/app/settings/api-keys", icon: Key },
      { label: nav_app_integrations(), href: "/app/settings/integrations", icon: Plug },
      { label: nav_app_webhooks(), href: "/app/settings/webhooks", icon: Webhook },
    ],
  };
  if (user?.role !== "admin") return [workspace];
  return [workspace, { items: [{ label: nav_admin(), href: "/admin/dashboard", icon: Shield }] }];
}

export function adminNav(): NavGroup[] {
  return [
    {
      items: [
        { label: nav_admin_dashboard(), href: "/admin/dashboard", icon: LayoutDashboard },
        { label: nav_admin_users(), href: "/admin/users", icon: Users },
        { label: nav_admin_api_keys(), href: "/admin/api-keys", icon: Key },
        { label: nav_admin_blog(), href: "/admin/blog", icon: FileText },
        { label: nav_admin_media(), href: "/admin/media", icon: Image },
        { label: nav_admin_moderation(), href: "/admin/moderation", icon: Shield },
        { label: nav_admin_audit(), href: "/admin/audit", icon: Clock },
        { label: nav_admin_integrations(), href: "/admin/integrations", icon: Plug },
        { label: nav_admin_feature_flags(), href: "/admin/feature-flags", icon: Flag },
        { label: nav_admin_experiments(), href: "/admin/experiments", icon: FlaskConical },
        { label: nav_admin_webhooks(), href: "/admin/webhooks", icon: Webhook },
        { label: nav_admin_settings(), href: "/admin/settings", icon: Settings },
      ],
    },
    { items: [{ label: nav_admin_back_to_app(), href: "/app/dashboard", icon: ArrowLeft }] },
  ];
}
