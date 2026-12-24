import { readFileSync, existsSync } from "node:fs";
import { basename, extname } from "node:path";
import { parse } from "svelte/compiler";
import ts from "typescript";

type Hit = { offset: number; text: string };

const skipped = [
  /\.(md|json|lock|png|ico|jar|db|db-wal|db-shm)$/,
  /^src\/lib\/paraglide\//,
  /^drizzle\/meta\//,
  /^src\/lib\/server\/vendor\/hyper\//,
];
const hashNamed = new Set([".npmrc", ".gitignore", ".env.example"]);
const hashExtensions = new Set([".yml", ".yaml", ".toml", ".sh"]);

const cssTokens = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\//g;
const sqlTokens = /'(?:''|[^'])*'|"(?:""|[^"])*"|`[^`]*`|--[^\n]*|\/\*[\s\S]*?\*\//g;
const tlaTokens = /"(?:\\.|[^"\\\n])*"|\\\*[^\n]*|\(\*[\s\S]*?\*\)/g;
const htmlComments = /<!--[\s\S]*?-->/g;
const embedded = /<(script|style)\b[^>]*>([\s\S]*?)<\/\1>/gi;

function matches(source: string, pattern: RegExp, base = 0): Hit[] {
  return [...source.matchAll(pattern)]
    .filter(([text]) => !/^["'`]/.test(text))
    .map((match) => ({ offset: base + match.index, text: match[0] }));
}

function scriptComments(source: string, base = 0): Hit[] {
  const file = ts.createSourceFile("source.ts", source, ts.ScriptTarget.Latest, true);
  const found = new Map<number, Hit>();
  const collect = (ranges: readonly ts.CommentRange[] | undefined) => {
    for (const { pos, end } of ranges ?? []) found.set(pos, { offset: base + pos, text: source.slice(pos, end) });
  };
  const visit = (node: ts.Node) => {
    if (ts.isJSDoc(node)) return;
    collect(ts.getLeadingCommentRanges(source, node.pos));
    collect(ts.getTrailingCommentRanges(source, node.end));
    for (const child of node.getChildren(file)) visit(child);
  };
  visit(file);
  return [...found.values()];
}

function svelteComments(source: string): Hit[] {
  const ast = parse(source, { modern: true });
  const scripted = ast.comments.map(({ start, end }) => ({ offset: start, text: source.slice(start, end) }));
  const styled = ast.css ? matches(source.slice(ast.css.start, ast.css.end), cssTokens, ast.css.start) : [];
  const markup = source.replace(embedded, (block) => block.replace(/[^\n]/g, " "));
  return [...scripted, ...styled, ...matches(markup, htmlComments)];
}

function markupComments(source: string): Hit[] {
  const blocks = [...source.matchAll(embedded)].flatMap((match) => {
    const [block, tag = "", body = ""] = match;
    const base = match.index + block.indexOf(">") + 1;
    return tag.toLowerCase() === "script" ? scriptComments(body, base) : matches(body, cssTokens, base);
  });
  const markup = source.replace(embedded, (block) => block.replace(/[^\n]/g, " "));
  return [...blocks, ...matches(markup, htmlComments)];
}

function lineComments(source: string, marker: string): Hit[] {
  const pattern = new RegExp(`^[ \\t]*${marker}[^\\n]*`, "gm");
  return [...source.matchAll(pattern)].map((match) => ({ offset: match.index, text: match[0].trimStart() }));
}

function commentsIn(path: string, source: string): Hit[] {
  const name = basename(path);
  const extension = extname(path);
  if ([".ts", ".js", ".mjs", ".cjs"].includes(extension)) return scriptComments(source);
  if (extension === ".svelte") return svelteComments(source);
  if (extension === ".html" || extension === ".svg") return markupComments(source);
  if (extension === ".css") return matches(source, cssTokens);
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
  if (/@deprecated\b|[@#]__PURE__/.test(text)) return true;
  const body = text.replace(/^(\/\/|\/\*|<!--|--|#|;|\\\*|\(\*)\s*/, "");
  return body.startsWith("why:") && !text.includes("\n");
}

const listed = Bun.spawnSync(["git", "ls-files", "-co", "--exclude-standard", "-z"]);
if (listed.exitCode !== 0) throw new Error(listed.stderr.toString());

const paths = listed.stdout
  .toString()
  .split("\0")
  .filter((path) => path && !skipped.some((pattern) => pattern.test(path)) && existsSync(path));

const failures = paths.flatMap((path) => {
  const source = readFileSync(path, "utf8");
  return commentsIn(path, source)
    .filter((hit) => !allowed(hit))
    .map((hit) => `${path}:${source.slice(0, hit.offset).split("\n").length}`);
});

for (const failure of failures) console.log(failure);
process.exit(failures.length > 0 ? 1 : 0);
