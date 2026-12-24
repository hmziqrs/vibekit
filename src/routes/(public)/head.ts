import { ogPathFor } from "@hmziqrs/brand-core/og";

import site from "#lib/site.ts";

export function pageHead(title: string, description: string, path: string, image?: string | null) {
  return {
    title: title === site.name ? title : `${title} — ${site.name}`,
    description,
    image: { src: image ?? ogPathFor(path), width: 1200, height: 630, alt: title },
  };
}
