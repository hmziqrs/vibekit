import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";

const FILES = [
  "AGENTS.md",
  "CLAUDE.md",
  "README.md",
  "package.json",
  "bun.lock",
  "bunfig.toml",
  "tsconfig.json",
  "vite.config.ts",
  "brand.config.ts",
  "hyper.lock.json",
  ".env.example",
];
const DIRECTORIES = ["deploy", "drizzle", "messages", "project.inlang", "static", "scripts", "tests/e2e", "src"];
const SOURCES = [
  "src/app.html",
  "src/app.css",
  "src/app.d.ts",
  "src/hooks.ts",
  "src/hooks.server.ts",
  "src/api.server.ts",
  "src/jobs.server.ts",
  "src/routes",
  "src/lib",
];
const ABSENT = ["docs", "src/app.ts"];
const AGENTS_MAX_LINES = 60;
const AGENTS_HEADINGS = ["## Map", "## Domain files", "## Directions", "## Frozen"];
const DOMAINS_ROOT = "src/lib/domains";
const DOMAINS = [
  "analytics",
  "announcements",
  "api-keys",
  "audit",
  "auth",
  "billing",
  "blog",
  "comments",
  "config",
  "contact",
  "dashboard",
  "experiments",
  "feature-flags",
  "integrations",
  "items",
  "media",
  "moderation",
  "newsletter",
  "notifications",
  "orgs",
  "search",
  "site-index",
  "system",
  "users",
  "waitlist",
  "webhooks",
];
const DOMAIN_REQUIRED = ["contract.ts", "service.server.ts"];
const PUBLIC_ENTRY = /\/(contract|service\.server)(\.ts)?$/;
const OTHER_DOMAIN = /(?:^|[/#$])lib\/domains\/([^/]+)\//;
const OWN_SOURCES = "{*,{src,scripts,tests}/**/*}.{ts,svelte}";
const GENERATED = /^src\/lib\/(?:paraglide|server\/vendor\/hyper)\//;
const ROUTES_FILE = /routes\.server\.ts$/;
const SERVICE_FILE = /service\.server\.ts$/;
const SQL_SPECIFIER = /^drizzle-orm(\/|$)|\/db\/tables\//;
const SERVER_IMPORT =
  /^\s*import (?!type\b)[^;]*?"(?:#lib\/server\/[^"]*|[^"]*\.server(?:\.ts)?|drizzle-orm(?:\/[^"]*)?|bun:[^"]*)"/m;
const HTTP_ERRORS = "#lib/server/http/errors.server.ts";
const HTTP_RESPONSE = /\b(?:errorResponse|new Response|Response\.json)\b/;
const TABLE_WRITE = /\.(?:insert|update|delete)\(([a-zA-Z]+)\)/g;
const TABLES_IMPORT = /import \{([^}]*)\} from "#lib\/server\/db\/tables\/[^"]+"/g;
const IMPORT_SPECIFIER = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;

const isFile = (path: string) => existsSync(path) && statSync(path).isFile();
const isDirectory = (path: string) => existsSync(path) && statSync(path).isDirectory();
const text = (path: string) => (isFile(path) ? readFileSync(path, "utf8") : "");

function agentsFailures(): string[] {
  const lines = text("AGENTS.md").replace(/\n$/, "").split("\n");
  return [
    ...(lines.length > AGENTS_MAX_LINES ? [`AGENTS.md has ${lines.length} lines`] : []),
    ...(lines[0] === "# AGENTS.md" ? [] : ["AGENTS.md first line"]),
    ...AGENTS_HEADINGS.filter((heading) => !lines.includes(heading)).map((heading) => `AGENTS.md lacks ${heading}`),
  ];
}

function domainFolders(): string[] {
  if (!isDirectory(DOMAINS_ROOT)) return [];
  return readdirSync(DOMAINS_ROOT).filter((name) => isDirectory(`${DOMAINS_ROOT}/${name}`));
}

function folderFailures(): string[] {
  const found = domainFolders();
  return [
    ...DOMAINS.filter((name) => !found.includes(name)).map((name) => `missing domain ${name}`),
    ...found.filter((name) => !DOMAINS.includes(name)).map((name) => `unknown domain ${name}`),
  ];
}

function specifiers(path: string): string[] {
  return [...text(path).matchAll(IMPORT_SPECIFIER)].flatMap(([, specifier]) => specifier ?? []);
}

function parentImportFailures(): string[] {
  return [...new Bun.Glob(OWN_SOURCES).scanSync()]
    .filter((path) => !GENERATED.test(path))
    .toSorted()
    .flatMap((path) =>
      specifiers(path)
        .filter((specifier) => /(?:^|\/)\.\.(?:\/|$)/.test(specifier))
        .map((specifier) => `${path} imports ${specifier}`),
    );
}

function forbidden(domain: string, specifier: string): boolean {
  const other = OTHER_DOMAIN.exec(specifier)?.[1];
  if (other === undefined || other === domain) return false;
  return !(specifier.startsWith("#lib/") && PUBLIC_ENTRY.test(specifier));
}

const domainFiles = () => [...new Bun.Glob("**/*.{ts,svelte}").scanSync({ cwd: DOMAINS_ROOT })].toSorted();

function importFailures(): string[] {
  return domainFiles().flatMap((path) => {
    const domain = path.split("/")[0] ?? "";
    return specifiers(`${DOMAINS_ROOT}/${path}`)
      .filter((specifier) => forbidden(domain, specifier))
      .map((specifier) => `${DOMAINS_ROOT}/${path} imports ${specifier}`);
  });
}

function layerFailures(): string[] {
  const paths = domainFiles().map((path) => `${DOMAINS_ROOT}/${path}`);
  const queries = (path: string) => specifiers(path).some((specifier) => SQL_SPECIFIER.test(specifier));
  return [
    ...paths.filter((path) => ROUTES_FILE.test(path) && queries(path)).map((path) => `${path} has SQL`),
    ...paths
      .filter((path) => SERVICE_FILE.test(path) && HTTP_RESPONSE.test(text(path)))
      .map((path) => `${path} has HTTP`),
    ...paths
      .filter((path) => !ROUTES_FILE.test(path) && specifiers(path).includes(HTTP_ERRORS))
      .map((path) => `${path} throws HTTP errors; use #lib/server/errors.ts`),
    ...paths
      .filter((path) => !/\.server\.ts$/.test(path) && SERVER_IMPORT.test(text(path)))
      .map((path) => `${path} imports server code, so its name needs .server`),
  ];
}

function tablesWritten(path: string): string[] {
  const source = text(path);
  const tables = new Set([...source.matchAll(TABLES_IMPORT)].flatMap(([, names = ""]) => names.match(/\w+/g) ?? []));
  return [...source.matchAll(TABLE_WRITE)].flatMap(([, name]) => (name && tables.has(name) ? name : []));
}

function ownershipFailures(): string[] {
  const writers = new Map<string, Set<string>>();
  for (const path of domainFiles()) {
    for (const table of tablesWritten(`${DOMAINS_ROOT}/${path}`)) {
      writers.set(table, (writers.get(table) ?? new Set()).add(path.split("/")[0] ?? ""));
    }
  }
  return [...writers]
    .filter(([, domains]) => domains.size > 1)
    .map(([table, domains]) => `${table} is written by ${[...domains].join(" and ")}`);
}

function specFailures(): string[] {
  const files = readdirSync("tla");
  return files
    .filter((name) => name.endsWith(".tla") && !files.includes(name.replace(/\.tla$/, ".cfg")))
    .map((name) => `tla/${name} has no .cfg, so everystate would skip it`);
}

const checks: string[][] = [
  [...FILES.filter((path) => !isFile(path)), ...DIRECTORIES.filter((path) => !isDirectory(path))],
  SOURCES.filter((path) => !existsSync(path)),
  ABSENT.filter((path) => existsSync(path)),
  text("CLAUDE.md") === "@AGENTS.md\n" ? [] : ["CLAUDE.md is not exactly @AGENTS.md and one LF"],
  agentsFailures(),
  folderFailures(),
  domainFolders().flatMap((name) =>
    DOMAIN_REQUIRED.map((file) => `${DOMAINS_ROOT}/${name}/${file}`).filter((path) => !isFile(path)),
  ),
  importFailures(),
  parentImportFailures(),
  layerFailures(),
  ownershipFailures(),
  specFailures(),
];

const failures = checks.flatMap((details, index) => details.map((detail) => `FAIL ${index + 1}: ${detail}`));

for (const failure of failures) console.log(failure);
if (failures.length === 0) console.log("structure ok");
process.exit(failures.length > 0 ? 1 : 0);
