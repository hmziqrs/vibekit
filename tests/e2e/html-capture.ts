import { mkdir, writeFile } from "node:fs/promises";
import { posix } from "node:path";

import { test as base, type Page } from "@playwright/test";

import { forwardedAddress } from "./helpers/address";

export { expect, request, type APIRequestContext, type Page } from "@playwright/test";

const SEEDED_CONSENT = "e2e-consent-seeded";

async function declineConsentOnce(page: Page): Promise<void> {
  await page.addInitScript((flag) => {
    if (sessionStorage.getItem(flag)) return;
    sessionStorage.setItem(flag, "1");
    localStorage.setItem("consent", "declined");
    localStorage.setItem("consent-choices", JSON.stringify({ analytics: false }));
  }, SEEDED_CONSENT);
}

async function saveResponse(page: Page, pathname: string): Promise<void> {
  const response = await page.request.get(pathname);
  if (!response.ok()) return;
  const target = posix.join("e2e-html", posix.normalize(pathname));
  await mkdir(posix.dirname(target), { recursive: true });
  await writeFile(target, await response.body());
}

async function saveLinkedFiles(page: Page): Promise<void> {
  const copies = page.locator('link[rel="alternate"]:is([type="text/markdown"], [type="text/plain"])');
  const hrefs = await copies.evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  const cards = page.locator('meta[property="og:image"], meta[name="twitter:image"]');
  const images = await cards.evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content") ?? ""));
  const rendered = images.map((image) => new URL(image, page.url()).pathname);
  const paths = [
    ...hrefs.map((href) => new URL(href).pathname),
    ...rendered.filter((pathname) => pathname.startsWith("/og/blog/")),
    "/llms.txt",
  ];
  for (const pathname of new Set(paths)) await saveResponse(page, pathname);
}

async function hydrated(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      !document.documentElement.innerHTML.includes("__sveltekit_") ||
      document.getElementById("svelte-announcer") !== null,
  );
}

function awaitHydrationOnNavigation(page: Page): void {
  const goto = page.goto.bind(page);
  const reload = page.reload.bind(page);
  page.goto = async (url, options) => {
    const response = await goto(url, options);
    await hydrated(page);
    return response;
  };
  page.reload = async (options) => {
    const response = await reload(options);
    await hydrated(page);
    return response;
  };
}

export const test = base.extend<{ capturedHtml: undefined }>({
  page: async ({ page }, use) => {
    awaitHydrationOnNavigation(page);
    await declineConsentOnce(page);
    await use(page);
  },
  capturedHtml: [
    async ({ page }, use, testInfo) => {
      await use(undefined);
      if (page.isClosed() || page.url() === "about:blank") return;
      const isDocument = await page.evaluate(() => document.contentType === "text/html");
      if (!isDocument) return;
      const directory = posix.join("e2e-html", posix.normalize(new URL(page.url()).pathname));
      await mkdir(directory, { recursive: true });
      const content = await page.content();
      await writeFile(posix.join(directory, `${testInfo.testId}.html`), content);
      await writeFile(posix.join(directory, "index.html"), content);
      await saveLinkedFiles(page);
    },
    { auto: true },
  ],
  extraHTTPHeaders: async ({ extraHTTPHeaders }, use, workerInfo) => {
    await use({ ...extraHTTPHeaders, "x-forwarded-for": forwardedAddress(workerInfo.workerIndex) });
  },
});
