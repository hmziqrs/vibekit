import { existsSync, readFileSync, statSync } from "node:fs";

const retired = new RegExp(
  [
    "cloud" + "flare",
    "wran" + "gler",
    "worker" + "d",
    "mini" + "flare",
    "turn" + "stile",
    "hon" + "ker",
    "cdn" + "-cgi",
    "cloud" + "flareinsights",
    "workers" + "\\.dev",
    "\\bc" + "f-",
    "R" + "2_",
    "\\bD" + "1\\b",
    "d" + "1database",
    "\\bC" + "F_",
  ].join("|"),
  "i",
);

const retiredEntry = new RegExp(
  `^\\s+"(${"wran" + "gler"}|${"worker" + "d"}|@${"cloud" + "flare"}\\/[^"]+)": \\[`,
  "m",
);

const listed = Bun.spawnSync(["git", "ls-files", "-z"]);
if (listed.exitCode !== 0) throw new Error(listed.stderr.toString());

function textOf(path: string): string {
  if (!existsSync(path) || !statSync(path).isFile()) return "";
  const source = readFileSync(path, "utf8");
  return source.includes("\0") ? "" : source;
}

const failures = listed.stdout
  .toString()
  .split("\0")
  .filter((path) => path !== "")
  .filter((path) => {
    if (path === "bun.lock") return retiredEntry.test(textOf(path));
    return retired.test(path) || retired.test(textOf(path));
  });

for (const failure of failures) console.log(failure);
process.exit(failures.length > 0 ? 1 : 0);
