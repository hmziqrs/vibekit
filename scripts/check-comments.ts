import { readFileSync, existsSync } from "node:fs";
import { basename, extname } from "node:path";

type Hit = { offset: number; text: string };

const generated = /^(drizzle\/meta\/|src\/lib\/paraglide\/|src\/lib\/server\/vendor\/hyper\/)/;
const hashNamed = new Set(["Caddyfile", ".gitignore", ".env.example"]);
const hashExtensions = new Set([".yml", ".yaml", ".toml", ".sh", ".service", ".timer"]);

const sqlTokens = /'(?:''|[^'])*'|"(?:""|[^"])*"|`[^`]*`|--[^\n]*|\/\*[\s\S]*?\*\//g;
const tlaTokens = /"(?:\\.|[^"\\\n])*"|\\\*[^\n]*|\(\*[\s\S]*?\*\)/g;
const typeTokens = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
const svgTokens = /<!--[\s\S]*?-->/g;

function matches(source: string, pattern: RegExp): Hit[] {
  return [...source.matchAll(pattern)]
    .filter(([text]) => !/^["'`]/.test(text))
    .map((match) => ({ offset: match.index, text: match[0] }));
}

function lineComments(source: string, marker: string): Hit[] {
  const pattern = new RegExp(`^[ \\t]*${marker}[^\\n]*`, "gm");
  return [...source.matchAll(pattern)].map((match) => ({ offset: match.index, text: match[0].trimStart() }));
}

function commentsIn(path: string, source: string): Hit[] {
  const name = basename(path);
  const extension = extname(path);
  if (name.endsWith(".d.ts")) return matches(source, typeTokens);
  if (extension === ".svg") return matches(source, svgTokens);
  if (extension === ".sql") return matches(source, sqlTokens);
  if (extension === ".tla" || extension === ".cfg") return matches(source, tlaTokens);
  if (name === ".editorconfig") return lineComments(source, ";");
  if (hashNamed.has(name) || hashExtensions.has(extension)) return lineComments(source, "#");
  return [];
}

function allowed({ offset, text }: Hit): boolean {
  if (offset === 0 && text.startsWith("#!")) return true;
  if (text.startsWith("--> statement-breakpoint")) return true;
  if (/^\/\/\/\s*<reference\s/.test(text)) return true;
  const body = text.replace(/^(\/\/|\/\*|<!--|--|#|;|\\\*|\(\*)\s*/, "");
  return body.startsWith("why:") && !text.includes("\n");
}

const listed = Bun.spawnSync(["git", "ls-files", "-co", "--exclude-standard", "-z"]);
if (listed.exitCode !== 0) throw new Error(listed.stderr.toString());

const paths = listed.stdout
  .toString()
  .split("\0")
  .filter((path) => path && !generated.test(path) && existsSync(path));

const failures = paths.flatMap((path) => {
  const source = readFileSync(path, "utf8");
  return commentsIn(path, source)
    .filter((hit) => !allowed(hit))
    .map((hit) => `${path}:${source.slice(0, hit.offset).split("\n").length}`);
});

for (const failure of failures) console.log(failure);
process.exit(failures.length > 0 ? 1 : 0);
