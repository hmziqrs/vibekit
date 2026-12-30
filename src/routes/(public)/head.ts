import { ogPathFor } from "@hmziqrs/brand-core/og";
import { twinPath } from "@hmziqrs/brand-core/site-index";

import { localizeHref } from "#lib/paraglide/runtime.js";
import site from "#lib/site.ts";

export function twinLinks(path: string) {
  return { md: twinPath(path, ".md"), txt: twinPath(path, ".txt") };
}

export function pageHead(title: string, description: string, path: string, image?: string | null) {
  return {
    title: title === site.name ? title : `${title} · ${site.name}`,
    description,
    image: { src: image ?? localizeHref(ogPathFor(path)), width: 1200, height: 630, alt: title },
  };
}
