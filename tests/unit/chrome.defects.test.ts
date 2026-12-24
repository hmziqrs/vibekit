import { afterAll, describe, expect, it } from "bun:test";

import { contactPage } from "#lib/pages.ts";
import { baseLocale, overwriteGetLocale } from "#lib/paraglide/runtime.js";
import { siteChrome } from "#lib/site-chrome.ts";
import site from "#lib/site.ts";

const REPOSITORY = "https://github.com/hmziqrs/vibekit";
const ARABIC_SCRIPT = /\p{Script_Extensions=Arabic}/u;

function inLocale(locale: "en" | "ur") {
  overwriteGetLocale(() => locale);
  return siteChrome();
}

afterAll(() => overwriteGetLocale(() => baseLocale));

const labelsOf = (chrome: ReturnType<typeof siteChrome>) => [
  ...chrome.nav.links.map((link) => link.label),
  ...chrome.footer.columns.flatMap((column) => [column.title, ...column.links.map((link) => link.label)]),
];

describe("menu and footer", () => {
  it("keeps the English labels and links", () => {
    const chrome = inLocale("en");

    expect(chrome.nav.links.map((link) => [link.label, link.href])).toEqual([
      ["Features", "/features"],
      ["Pricing", "/pricing"],
      ["Blog", "/blog"],
    ]);
    expect(chrome.footer.columns.map((column) => column.title)).toEqual(["Product", "Resources", "Legal"]);
  });

  it("translates every label on Urdu pages", () => {
    const labels = labelsOf(inLocale("ur"));

    expect(labels.filter((label) => !ARABIC_SCRIPT.test(label))).toEqual([]);
  });

  it("keeps Urdu readers on Urdu pages", () => {
    const chrome = inLocale("ur");
    const hrefs = [
      chrome.nav.href,
      ...chrome.nav.links.map((link) => link.href),
      ...chrome.footer.columns.flatMap((column) => column.links.map((link) => link.href)),
    ];

    expect(hrefs.filter((href) => href?.startsWith("/") && !/^\/ur(\/|$)/.test(href))).toEqual([]);
    expect(hrefs).toContain(REPOSITORY);
    expect(chrome.footer.status?.href).toBe("/ur/changelog");
  });
});

describe("external links", () => {
  it("points GitHub at the repository and lists no X account", () => {
    expect(site.socials).toEqual([{ platform: "github", href: REPOSITORY }]);
    const links = JSON.stringify([site, contactPage()]);
    expect(links).not.toMatch(/https:\/\/(www\.)?(twitter|x|github)\.com\/?"/);
  });
});

describe("language switching", () => {
  const source = (path: string) => Bun.file(new URL(`../../src/${path}`, import.meta.url)).text();

  it.each([
    "routes/(public)/+layout.svelte",
    "routes/(blog)/+layout.svelte",
    "routes/(auth)/+layout.svelte",
    "routes/+error.svelte",
  ])("%s offers the kit locale switcher", async (layout) => {
    expect(await source(layout)).toContain("<SiteNavEnd />");
    expect(await source("lib/app/site-nav-end.svelte")).toContain("<LocaleSwitcher path={fullPath} />");
  });
});
