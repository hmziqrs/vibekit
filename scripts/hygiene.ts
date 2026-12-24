const listed = Bun.spawnSync(["git", "ls-files", "-z"]);
if (listed.exitCode !== 0) throw new Error(listed.stderr.toString());

const localNotes = new Bun.Glob(".claude/*.local.md");
const forbidden = new Set([".claude/scheduled_tasks.lock", "tsconfig.tsbuildinfo"]);

const failures = listed.stdout
  .toString()
  .split("\0")
  .filter((path) => path.startsWith("data/") || localNotes.match(path) || forbidden.has(path));

for (const failure of failures) console.log(failure);
process.exit(failures.length > 0 ? 1 : 0);
