import { stripLocale } from "@hmziqrs/brand-core/i18n/routing";
import type { NavGroup } from "@hmziqrs/brand-svelte/blocks/app/shell/types.js";

import { admin_analytics_title } from "#lib/paraglide/messages/admin_analytics_title.js";
import { admin_billing_title } from "#lib/paraglide/messages/admin_billing_title.js";
import { admin_comments_title } from "#lib/paraglide/messages/admin_comments_title.js";
import { admin_newsletter_title } from "#lib/paraglide/messages/admin_newsletter_title.js";
import { billing_title } from "#lib/paraglide/messages/billing_title.js";
import { notifications_pref_title } from "#lib/paraglide/messages/notifications_pref_title.js";
import { onboarding_welcome } from "#lib/paraglide/messages/onboarding_welcome.js";
import { search_page_title } from "#lib/paraglide/messages/search_page_title.js";
import { baseLocale, locales } from "#lib/paraglide/runtime.js";

const OUTSIDE_NAV: Record<string, () => string> = {
  "/admin/analytics": admin_analytics_title,
  "/admin/billing": admin_billing_title,
  "/admin/comments": admin_comments_title,
  "/admin/newsletter": admin_newsletter_title,
  "/app/onboarding": onboarding_welcome,
  "/app/search": search_page_title,
  "/app/settings/billing": billing_title,
  "/app/settings/notifications": notifications_pref_title,
};

export function pageTitle(nav: NavGroup[], pathname: string): string | undefined {
  const path = stripLocale(pathname, locales, baseLocale);
  const titles = [
    ...nav.flatMap((group) => group.items.map((item) => ({ href: item.href, title: item.label }))),
    ...Object.entries(OUTSIDE_NAV).map(([href, title]) => ({ href, title: title() })),
  ];
  return titles
    .filter(({ href }) => path === href || path.startsWith(`${href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.title;
}
