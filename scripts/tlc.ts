import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, parse, resolve } from "node:path";

const JAR_SHA256 = "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88";
const SPEC_COUNT = 20;
const PASSED = "Model checking completed. No error has been found.";

const root = resolve(import.meta.dir, "..");
const jar = join(root, "tla2tools.jar");
const specs = join(root, "tla");

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

async function checkJar(): Promise<void> {
  if (!existsSync(jar)) fail(`Missing ${jar}`);
  const hash = new Bun.CryptoHasher("sha256").update(await Bun.file(jar).arrayBuffer()).digest("hex");
  if (hash !== JAR_SHA256) fail(`${jar} has SHA-256 ${hash}, expected ${JAR_SHA256}`);
}

function check(name: string, directory: string): { passed: boolean; output: string } {
  const run = Bun.spawnSync(
    ["java", "-jar", jar, "-config", `${name}.cfg`, "-workers", "1", "-cleanup", `${name}.tla`],
    { cwd: directory, stdout: "pipe", stderr: "pipe" },
  );
  const output = `${run.stdout.toString()}${run.stderr.toString()}`;
  return { passed: run.exitCode === 0 && output.includes(PASSED), output };
}

await checkJar();

const names = readdirSync(specs)
  .filter((file) => file.endsWith(".tla"))
  .map((file) => parse(file).name)
  .toSorted();
if (names.length !== SPEC_COUNT) fail(`Expected ${SPEC_COUNT} specs in ${specs}, found ${names.length}`);

const directory = mkdtempSync(join(tmpdir(), "tlc-"));
let failure: { name: string; output: string } | undefined;
try {
  cpSync(specs, directory, { recursive: true });
  for (const name of names) {
    const { passed, output } = check(name, directory);
    if (!passed) {
      failure = { name, output };
      break;
    }
    process.stdout.write(`ok ${name}\n`);
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
if (failure) fail(`${failure.output}\nTLC failed: ${failure.name}`);
process.stdout.write(`TLC passed ${names.length} specs\n`);
