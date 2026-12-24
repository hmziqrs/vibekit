import { standardContactPage, standardNotFoundPage, type StandardPagesInput } from "@hmziqrs/brand-core/pages";
import { pagesMessages } from "@hmziqrs/brand-svelte/pages";

import { latest } from "./release.ts";
import site from "./site.ts";

function socialHref(platform: string): string | undefined {
  return site.socials.find((social) => social.platform === platform)?.href;
}

export const pagesInput: StandardPagesInput = {
  siteName: site.name,
  siteUrl: site.url,
  updated: latest?.date ?? "",
  trailingSlash: site.trailingSlash,
  githubUrl: socialHref("github"),
  socials: { githubHref: socialHref("github"), xHref: socialHref("x") },
};

export const contactPage = (): ReturnType<typeof standardContactPage> => standardContactPage(pagesInput, pagesMessages);

export const notFoundPage = (): ReturnType<typeof standardNotFoundPage> =>
  standardNotFoundPage(pagesInput, pagesMessages);
