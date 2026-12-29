import { localizedChrome, localizedHrefFor } from "@hmziqrs/brand-core/i18n/routing";
import type { NavLink } from "@hmziqrs/brand-svelte/components/nav-bar.svelte";

import { brandkit_kit_nav_github } from "#lib/paraglide/messages/brandkit_kit_nav_github.js";
import { brandkit_pages_footer_legal_title } from "#lib/paraglide/messages/brandkit_pages_footer_legal_title.js";
import { nav_blog } from "#lib/paraglide/messages/nav_blog.js";
import { nav_features } from "#lib/paraglide/messages/nav_features.js";
import { nav_pricing } from "#lib/paraglide/messages/nav_pricing.js";
import { site_footer_privacy } from "#lib/paraglide/messages/site_footer_privacy.js";
import { site_footer_product } from "#lib/paraglide/messages/site_footer_product.js";
import { site_footer_resources } from "#lib/paraglide/messages/site_footer_resources.js";
import { site_footer_support } from "#lib/paraglide/messages/site_footer_support.js";
import { site_footer_terms } from "#lib/paraglide/messages/site_footer_terms.js";
import { baseLocale, getLocale, locales } from "#lib/paraglide/runtime.js";
import { footerStatus } from "#lib/release.ts";
import site from "#lib/site.ts";

const LABELS: Record<string, () => string> = {
  Blog: nav_blog,
  Features: nav_features,
  GitHub: brandkit_kit_nav_github,
  Legal: brandkit_pages_footer_legal_title,
  Pricing: nav_pricing,
  "Privacy Policy": site_footer_privacy,
  Product: site_footer_product,
  Resources: site_footer_resources,
  Support: site_footer_support,
  "Terms of Service": site_footer_terms,
};

const translated = <Item extends { label: string }>(item: Item): Item => ({
  ...item,
  label: LABELS[item.label]?.() ?? item.label,
});

type Locale = ReturnType<typeof getLocale>;

const hrefIn = (locale: Locale) =>
  localizedHrefFor(locale, { locales, baseLocale, basePath: site.basePath, trailingSlash: site.trailingSlash });

export const localeHref = (path: string, locale: Locale): string => hrefIn(locale)(path);

export const homeHref = (): string => localeHref("/", getLocale());

export function siteChrome() {
  const go = hrefIn(getLocale());
  const { nav, footer } = localizedChrome(site, go);
  return {
    nav: { ...nav, links: nav.links.map(translated) as NavLink[] },
    footer: {
      ...footer,
      columns: footer.columns.map((column) => ({
        ...column,
        title: LABELS[column.title]?.() ?? column.title,
        links: column.links.map(translated),
      })),
      status: footerStatus && { ...footerStatus, href: go(footerStatus.href) },
    },
  };
}
