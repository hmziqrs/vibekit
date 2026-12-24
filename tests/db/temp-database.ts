import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function tempDirectory(): { path: (name: string) => string; remove: () => void } {
  const root = mkdtempSync(join(tmpdir(), "vibekit-db-"));
  return {
    path: (name) => join(root, name),
    remove: () => rmSync(root, { force: true, recursive: true }),
  };
}
