import { join } from "node:path";

type Messages = Record<string, unknown>;

const root = join(import.meta.dir, "..", "messages");

function load(path: string): Promise<Messages> {
  return Bun.file(join(root, path)).json() as Promise<Messages>;
}

function params(value: unknown): string {
  const found = JSON.stringify(value).matchAll(/\{([a-zA-Z_]\w*)\}/g);
  return [...new Set([...found].map((match) => match[1]))].toSorted().join(",");
}

function compare(en: Messages, ur: Messages): string[] {
  const keys = new Set([...Object.keys(en), ...Object.keys(ur)]);
  keys.delete("$schema");
  return [...keys].flatMap((key) => {
    if (!(key in en)) return [`${key}: missing from en.json`];
    if (!(key in ur)) return [`${key}: missing from ur.json`];
    if (params(en[key]) !== params(ur[key])) return [`${key}: placeholders differ`];
    return [];
  });
}

const problems = compare(await load("en.json"), await load("ur.json"));
const unnamed = Object.keys(await load("en.json")).filter(
  (key) => key !== "$schema" && !/^[a-z0-9]+(_[a-z0-9]+)+$/.test(key),
);
problems.push(...unnamed.map((key) => `${key}: expected <area>_<subject>_<element>`));

if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}
process.stdout.write("messages: en and ur match\n");
