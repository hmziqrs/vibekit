import type { SiteEntry } from "@hmziqrs/brand-core/site-index";
import { twinEntries } from "@hmziqrs/brand-core/twins";
import { error } from "@sveltejs/kit";

import { aboutContent } from "#lib/domains/site-index/about.ts";
import { automationContent } from "#lib/domains/site-index/automation.ts";
import { privacyDocument, termsDocument, type LegalText } from "#lib/domains/site-index/legal.ts";
import { PUBLIC_PAGES } from "#lib/domains/site-index/pages.ts";
import { twinResponse, type TwinFormat } from "#lib/domains/site-index/twin.server.ts";
import { about_title } from "#lib/paraglide/messages/about_title.js";
import { automation_title } from "#lib/paraglide/messages/automation_title.js";
import { brandkit_kit_legal_updated } from "#lib/paraglide/messages/brandkit_kit_legal_updated.js";
import { changelog_title } from "#lib/paraglide/messages/changelog_title.js";
import { terms_version_note } from "#lib/paraglide/messages/terms_version_note.js";
import { baseLocale, locales, type Locale } from "#lib/paraglide/runtime.js";
import { changelog } from "#lib/release.ts";
import site from "#lib/site.ts";

interface Context {
  locale: Locale;
  termsVersion: string;
}

interface Text {
  title: string;
  body: string;
}

const paragraphs = (...parts: string[]): string => parts.filter(Boolean).join("\n\n");
const fenced = (code: string, language = ""): string => `\`\`\`${language}\n${code}\n\`\`\``;
const numbered = (steps: string[]): string => steps.map((step, index) => `${index + 1}. ${step}`).join("\n");

function legalText({ title, updated, sections }: LegalText, { locale }: Context, note = ""): Text {
  const date = `${brandkit_kit_legal_updated({}, { locale })} ${site.date(updated, locale)}`;
  const body = sections.map((section) =>
    paragraphs(`## ${section.title}`, ...section.blocks.map(([, words]) => words)),
  );
  return { title: title.join(""), body: paragraphs(note, date, ...body) };
}

function aboutText(options: Context): Text {
  const about = aboutContent(options);
  return {
    title: about_title({}, options),
    body: paragraphs(
      about.mission,
      `## ${about.stackTitle}`,
      ...about.stack.map((part) => paragraphs(`### ${part.name}`, part.desc)),
      `## ${about.openTitle}`,
      about.openBody,
      `## ${about.ctaTitle}`,
      about.ctaBody,
    ),
  };
}

function platformText(platform: ReturnType<typeof automationContent>["platforms"][number]): string {
  const { example } = platform;
  return paragraphs(
    `## ${platform.title}`,
    platform.body,
    `### ${platform.triggerTitle}`,
    numbered(platform.triggers),
    `### ${platform.actionTitle}`,
    numbered(platform.actions),
    platform.actionCode ? fenced(platform.actionCode) : "",
    example ? paragraphs(`### ${example.title}`, example.body ?? "", fenced(example.code, example.language)) : "",
  );
}

function automationText(options: Context): Text {
  const content = automationContent(options);
  return {
    title: automation_title({}, options),
    body: paragraphs(
      content.lede,
      ...content.platforms.map(platformText),
      `## ${content.triggersTitle}`,
      content.triggersBody,
      content.events.map((event) => `- \`${event}\``).join("\n"),
      `## ${content.manifestTitle}`,
      content.manifestBody,
      fenced(content.manifest),
      content.manifestNote,
    ),
  };
}

const releasedSections = (markdown: string): string =>
  markdown
    .split(/^(?=## )/m)
    .slice(1)
    .filter((section) => !/^## \[?unreleased\]?\s*\n/i.test(section))
    .join("")
    .trim();

const TEXTS: Record<string, (context: Context) => Text> = {
  "/about": aboutText,
  "/changelog": (context) => ({ title: changelog_title({}, context), body: releasedSections(changelog) }),
  "/docs/automation": automationText,
  "/privacy": (context) => legalText(privacyDocument(context), context),
  "/terms": (context) =>
    legalText(termsDocument(context), context, terms_version_note({ version: context.termsVersion }, context)),
};

function textEntry(path: string, context: Context): SiteEntry | undefined {
  const page = PUBLIC_PAGES.find((entry) => entry.path === path);
  const text = TEXTS[path];
  if (!page?.twin?.includes(context.locale) || !text) return undefined;
  const { title, body } = text(context);
  const [, description] = page.meta(context);
  return { slug: path.slice(1), kind: "page", path, locales: page.twin, title, description, body };
}

export function textTwin(format: TwinFormat, path: string, context: Context): Response {
  const entry = textEntry(path, context);
  if (!entry) error(404);
  return twinResponse(format, entry, { locale: context.locale });
}

export function textTwinParams(): { page: string }[] {
  const entries = PUBLIC_PAGES.flatMap(({ path, twin }) =>
    twin ? [{ slug: path.slice(1), kind: "page", title: "", path, locales: twin, body: "" }] : [],
  );
  return twinEntries({ entries, locales, baseLocale }).map(({ md }) => ({ page: md.slice(1, -".md".length) }));
}
