import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

type Lock = { commit: string; files: Record<string, string> };

const root = join(import.meta.dir, "../..");
const vendor = join(root, "src/lib/server/vendor/hyper");
const lockPath = join(root, "hyper.lock.json");
const commitHash = /^[0-9a-f]{40}$/;

function sha256(path: string): string {
  return new Bun.CryptoHasher("sha256").update(readFileSync(path)).digest("hex");
}

function vendoredFiles(): Record<string, string> {
  const paths = readdirSync(vendor, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(vendor, join(entry.parentPath, entry.name)).split(sep).join("/"))
    .toSorted();
  return Object.fromEntries(paths.map((path) => [path, sha256(join(vendor, path))]));
}

function readLock(): Lock {
  const lock = JSON.parse(readFileSync(lockPath, "utf8")) as Partial<Lock>;
  if (!lock.commit || !commitHash.test(lock.commit) || !lock.files) {
    throw new Error("hyper.lock.json needs a 40 character commit and a files map");
  }
  return { commit: lock.commit, files: lock.files };
}

function drift(locked: Record<string, string>, actual: Record<string, string>): string[] {
  const expected = new Map(Object.entries(locked));
  const found = new Map(Object.entries(actual));
  const missing = [...expected.keys()].filter((path) => !found.has(path)).map((path) => `missing ${path}`);
  const unexpected = [...found].flatMap(([path, hash]) => {
    if (!expected.has(path)) return [`extra ${path}`];
    return expected.get(path) === hash ? [] : [`changed ${path}`];
  });
  return [...missing, ...unexpected];
}

function write(pin: string | undefined): void {
  const commit = pin ?? (existsSync(lockPath) ? readLock().commit : "");
  if (!commitHash.test(commit)) throw new Error("usage: hyper-drift.ts --write <40 character commit>");
  writeFileSync(lockPath, `${JSON.stringify({ commit, files: vendoredFiles() }, null, 2)}\n`);
}

const [mode, pin] = process.argv.slice(2);

if (mode === "--write") {
  write(pin);
} else if (mode === undefined) {
  const failures = drift(readLock().files, vendoredFiles());
  for (const failure of failures) console.log(failure);
  if (failures.length > 0) process.exit(1);
  console.log("hyper-drift ok");
} else {
  throw new Error(`unknown argument ${mode}`);
}
