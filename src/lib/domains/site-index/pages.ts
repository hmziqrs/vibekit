import { about_meta_description } from "#lib/paraglide/messages/about_meta_description.js";
import { about_meta_title } from "#lib/paraglide/messages/about_meta_title.js";
import { automation_meta_description } from "#lib/paraglide/messages/automation_meta_description.js";
import { automation_meta_title } from "#lib/paraglide/messages/automation_meta_title.js";
import { blog_description } from "#lib/paraglide/messages/blog_description.js";
import { blog_title } from "#lib/paraglide/messages/blog_title.js";
import { changelog_meta_description } from "#lib/paraglide/messages/changelog_meta_description.js";
import { changelog_title } from "#lib/paraglide/messages/changelog_title.js";
import { contact_meta_description } from "#lib/paraglide/messages/contact_meta_description.js";
import { contact_meta_title } from "#lib/paraglide/messages/contact_meta_title.js";
import { docs_meta_description } from "#lib/paraglide/messages/docs_meta_description.js";
import { docs_meta_title } from "#lib/paraglide/messages/docs_meta_title.js";
import { features_meta_title } from "#lib/paraglide/messages/features_meta_title.js";
import { features_stack_line } from "#lib/paraglide/messages/features_stack_line.js";
import { home_meta_description } from "#lib/paraglide/messages/home_meta_description.js";
import { home_meta_title } from "#lib/paraglide/messages/home_meta_title.js";
import { pricing_meta_description } from "#lib/paraglide/messages/pricing_meta_description.js";
import { pricing_meta_title } from "#lib/paraglide/messages/pricing_meta_title.js";
import { privacy_meta_description } from "#lib/paraglide/messages/privacy_meta_description.js";
import { privacy_title_accent } from "#lib/paraglide/messages/privacy_title_accent.js";
import { privacy_title_start } from "#lib/paraglide/messages/privacy_title_start.js";
import { terms_meta_description } from "#lib/paraglide/messages/terms_meta_description.js";
import { terms_title_accent } from "#lib/paraglide/messages/terms_title_accent.js";
import { terms_title_start } from "#lib/paraglide/messages/terms_title_start.js";
import { waitlist_description } from "#lib/paraglide/messages/waitlist_description.js";
import { waitlist_title } from "#lib/paraglide/messages/waitlist_title.js";
import { baseLocale, locales, type Locale } from "#lib/paraglide/runtime.js";

interface PublicPage {
  path: string;
  changefreq: "weekly" | "monthly" | "yearly";
  priority: number;
  meta: (options?: { locale: Locale }) => [title: string, description: string];
  twin?: readonly Locale[];
}

export const PUBLIC_PAGES: PublicPage[] = [
  {
    path: "/",
    changefreq: "weekly",
    priority: 1,
    meta: (options) => [home_meta_title({}, options), home_meta_description({}, options)],
  },
  {
    path: "/features",
    changefreq: "monthly",
    priority: 0.8,
    meta: (options) => [features_meta_title({}, options), features_stack_line({}, options)],
  },
  {
    path: "/pricing",
    changefreq: "monthly",
    priority: 0.8,
    meta: (options) => [pricing_meta_title({}, options), pricing_meta_description({}, options)],
  },
  {
    path: "/blog",
    changefreq: "weekly",
    priority: 0.9,
    meta: (options) => [blog_title({}, options), blog_description({}, options)],
  },
  {
    path: "/docs",
    changefreq: "monthly",
    priority: 0.6,
    meta: (options) => [docs_meta_title({}, options), docs_meta_description({}, options)],
  },
  {
    path: "/docs/automation",
    twin: locales,
    changefreq: "monthly",
    priority: 0.5,
    meta: (options) => [automation_meta_title({}, options), automation_meta_description({}, options)],
  },
  {
    path: "/about",
    twin: locales,
    changefreq: "monthly",
    priority: 0.5,
    meta: (options) => [about_meta_title({}, options), about_meta_description({}, options)],
  },
  {
    path: "/changelog",
    twin: [baseLocale],
    changefreq: "monthly",
    priority: 0.4,
    meta: (options) => [changelog_title({}, options), changelog_meta_description({}, options)],
  },
  {
    path: "/contact",
    changefreq: "monthly",
    priority: 0.3,
    meta: (options) => [contact_meta_title({}, options), contact_meta_description({}, options)],
  },
  {
    path: "/waitlist",
    changefreq: "monthly",
    priority: 0.3,
    meta: (options) => [waitlist_title({}, options), waitlist_description({}, options)],
  },
  {
    path: "/privacy",
    twin: locales,
    changefreq: "yearly",
    priority: 0.2,
    meta: (options) => [
      `${privacy_title_start({}, options)}${privacy_title_accent({}, options)}`,
      privacy_meta_description({}, options),
    ],
  },
  {
    path: "/terms",
    twin: locales,
    changefreq: "yearly",
    priority: 0.2,
    meta: (options) => [
      `${terms_title_start({}, options)}${terms_title_accent({}, options)}`,
      terms_meta_description({}, options),
    ],
  },
];
