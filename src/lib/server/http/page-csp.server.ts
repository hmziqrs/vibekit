import { themeInitScript } from "@hmziqrs/brand-core/theme";
import { createHash } from "node:crypto";

import site from "#lib/site.ts";

const themeInit = themeInitScript({ fallback: site.theme.default, key: site.theme.storageKey });
const hashOf = (script: string): string => `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
const THEME_INIT_SOURCE = hashOf(themeInit);
const SVELTE_EARLY_EVENT_SOURCES = `'unsafe-hashes' ${hashOf("this.__e=event")}`;
const CSP_META = /<meta http-equiv="content-security-policy" content="[^"]*">/;

function allow(policy: string, kind: string, source: string): string {
  return policy.replace(`${kind}-src `, `$&${source} `);
}

export function allowKitSources(policy: string): string {
  return allow(allow(policy, "script", `${THEME_INIT_SOURCE} ${SVELTE_EARLY_EVENT_SOURCES}`), "font", "data:");
}

export function allowKitSourcesInPage(html: string): string {
  return html.replace(CSP_META, (meta) => allowKitSources(meta));
}
