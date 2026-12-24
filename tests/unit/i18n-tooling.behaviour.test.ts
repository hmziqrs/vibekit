import { describe, expect, it } from "bun:test";

import en from "#root/messages/en.json";
import ur from "#root/messages/ur.json";

const root = Bun.fileURLToPath(import.meta.resolve("#root/package.json")).replace(/package\.json$/, "");
const keys = (messages: Record<string, unknown>) => Object.keys(messages).filter((key) => key !== "$schema");

describe("i18n Tooling", () => {
  it("ur.json has all keys from en.json", () => {
    expect(keys(en).filter((key) => !(key in ur))).toEqual([]);
  });

  it("en.json has all keys from ur.json", () => {
    expect(keys(ur).filter((key) => !(key in en))).toEqual([]);
  });

  it("both locales have the same key count", () => {
    expect(keys(en)).toHaveLength(keys(ur).length);
  });

  it("has at least 50 translation keys", () => {
    expect(keys(en).length).toBeGreaterThanOrEqual(50);
  });

  it("check-messages passes on the committed catalogues, placeholders included", () => {
    const run = Bun.spawnSync([process.execPath, "scripts/check-messages.ts"], { cwd: root });
    expect(run.stderr.toString()).toBe("");
    expect(run.stdout.toString()).toBe("messages: en and ur match\n");
    expect(run.exitCode).toBe(0);
  });
});
