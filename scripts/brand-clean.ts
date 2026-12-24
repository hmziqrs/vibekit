import { cpSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";

const CAPTURES = "e2e-html";
const BUILD_LAYERS = ["build/client", "build/prerendered"];
const LOCALE_HOMES = ["ur"];
const PRERENDERED = "build/prerendered";
const SERVER_ONLY_ROUTES = ["/blog/feed.xml /blog 200", "/ur/blog/feed.xml /ur/blog 200", "/_app/env.js / 200"];

function brandCheck(args: string[]): number {
  const run = Bun.spawnSync(["bunx", "--bun", "hmziq-brand", "check", ...args], {
    stdio: ["inherit", "inherit", "inherit"],
  });
  return run.exitCode ?? 1;
}

function repeatsPrerendered(source: string): boolean {
  if (basename(source) !== "index.html") return false;
  return existsSync(join(PRERENDERED, `${relative(CAPTURES, dirname(source))}.html`));
}

function stageSite(site: string): void {
  for (const layer of BUILD_LAYERS) cpSync(layer, site, { recursive: true });
  cpSync(CAPTURES, site, { recursive: true, filter: (source) => !repeatsPrerendered(source) });
  for (const locale of LOCALE_HOMES) {
    mkdirSync(join(site, locale), { recursive: true });
    renameSync(join(site, `${locale}.html`), join(site, locale, "index.html"));
  }
  writeFileSync(join(site, "_redirects"), `${SERVER_ONLY_ROUTES.join("\n")}\n`);
}

function checkRenderedSite(): number {
  const missing = [...BUILD_LAYERS, CAPTURES].filter((layer) => !existsSync(layer));
  if (missing.length > 0) {
    console.error(`Run the build and the end-to-end tests first. Missing: ${missing.join(", ")}`);
    return 1;
  }
  const stage = mkdtempSync(join(tmpdir(), "vibekit-brand-"));
  try {
    const site = join(stage, "client");
    mkdirSync(join(stage, "server"));
    stageSite(site);
    return brandCheck(["--html", site]);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

process.exit(brandCheck(["--no-html", "src"]) || checkRenderedSite());
