import { afterAll, describe, expect, it } from "bun:test";
import { readEnv } from "#lib/server/env.server.ts";
import extensions from "#root/.vscode/extensions.json";
import settings from "#root/.vscode/settings.json";
import pkg from "#root/package.json";
import { temporaryDatabase } from "#root/tests/ops/temp-database.ts";

const root = Bun.fileURLToPath(import.meta.resolve("#root/package.json")).replace(/package\.json$/, "");
const temporary = temporaryDatabase();
const scratch = temporary.directory.path("hooks");
afterAll(temporary.remove);

function sections(source: string): Map<string, Record<string, string>> {
  const found = new Map<string, Record<string, string>>([["", {}]]);
  let current = found.get("") ?? {};
  for (const line of source.split("\n").filter(Boolean)) {
    const [name = "", value] = line.split("=").map((part) => part.trim());
    if (value === undefined) found.set(name, (current = {}));
    else current[name] = value;
  }
  return found;
}

const editorconfig = (await import(`${root}.editorconfig`, { with: { type: "text" } })) as { default: string };
const config = sections(editorconfig.default);
const exists = (path: string) => Bun.spawnSync(["test", "-e", path], { cwd: root }).exitCode === 0;
const ignored = (path: string) => Bun.spawnSync(["git", "check-ignore", "-q", path], { cwd: root }).exitCode === 0;

describe("developer environment & DX", () => {
  describe(".editorconfig", () => {
    it("is present with a catch-all section", () => {
      expect(config.has("[*]")).toBe(true);
    });

    it("is the root config", () => {
      expect(config.get("")?.["root"]).toBe("true");
    });

    it("uses spaces with indent_size = 2", () => {
      expect(config.get("[*]")).toMatchObject({ indent_style: "space", indent_size: "2" });
    });

    it("uses lf line endings", () => {
      expect(config.get("[*]")?.["end_of_line"]).toBe("lf");
    });

    it("uses utf-8 charset", () => {
      expect(config.get("[*]")?.["charset"]).toBe("utf-8");
    });

    it("trims trailing whitespace except in markdown", () => {
      expect(config.get("[*]")?.["trim_trailing_whitespace"]).toBe("true");
      expect(config.get("[*.md]")?.["trim_trailing_whitespace"]).toBe("false");
    });
  });

  describe("git hooks", () => {
    it("syncs SvelteKit and installs the hooks on prepare", () => {
      expect(pkg.scripts.prepare).toContain("svelte-kit sync");
      expect(pkg.scripts.prepare).toContain("simple-git-hooks");
      expect(pkg.devDependencies["simple-git-hooks"]).toBeDefined();
    });

    it("installs a pre-commit hook that runs the format check, then lint", async () => {
      const run = (command: string[], env: Record<string, string> = {}) =>
        Bun.spawnSync(command, { cwd: scratch, env: { ...process.env, ...env } });
      await Bun.write(`${scratch}/package.json`, JSON.stringify({ "simple-git-hooks": pkg["simple-git-hooks"] }));
      await Bun.write(`${scratch}/bin/bun`, '#!/bin/sh\necho "$@"\n');
      run(["chmod", "+x", "bin/bun"]);
      run(["git", "init", "-q"]);
      expect(run([process.execPath, `${root}node_modules/simple-git-hooks/cli.js`]).exitCode).toBe(0);
      const hook = run(["sh", ".git/hooks/pre-commit"], { PATH: `${`${scratch}/bin`}:${process.env["PATH"]}` });
      expect(hook.stdout.toString()).toBe("run fmt:check\nrun lint\n");
    });
  });

  describe(".env.example", () => {
    const run = Bun.spawnSync(
      [process.execPath, "--env-file=.env.example", "-e", "console.log(JSON.stringify(process.env))"],
      { cwd: root, env: {} },
    );
    const example = JSON.parse(run.stdout.toString()) as Record<string, string>;

    it("is accepted by the environment reader", () => {
      expect(() => readEnv(example)).not.toThrow();
    });

    it("has ORIGIN with localhost default", () => {
      expect(readEnv(example).origin).toBe("http://localhost:5173");
    });

    it("has a development secret that production refuses", () => {
      expect(example["BETTER_AUTH_SECRET"]).toContain("dev-secret");
      const production = {
        ...example,
        NODE_ENV: "production",
        ORIGIN: "https://vibekit.link",
        VISITOR_HASH_KEY: "v".repeat(32),
        SMTP_URL: "smtp://localhost",
        EMAIL_FROM: "noreply@vibekit.link",
      };
      expect(() => readEnv(production)).toThrow("BETTER_AUTH_SECRET");
    });

    it("lists PUBLIC_FIREBASE_CONFIG", () => {
      expect(example).toHaveProperty("PUBLIC_FIREBASE_CONFIG");
    });
  });

  describe("ignored files", () => {
    it.each(["data/vibekit.db", "e2e-data/e2e.db", ".env", ".env.local", "build/index.js"])("ignores %s", (path) => {
      expect(ignored(path)).toBe(true);
    });

    it("keeps .env.example tracked", () => {
      expect(ignored(".env.example")).toBe(false);
    });
  });

  describe("vs code config", () => {
    it("has recommended extensions including playwright and editorconfig", () => {
      for (const id of ["ms-playwright.playwright", "editorconfig.editorconfig", "svelte.svelte-vscode"]) {
        expect(extensions.recommendations).toContain(id);
      }
    });

    it("has workspace settings for editor config", () => {
      expect(settings["editor.tabSize"]).toBe(2);
      expect(settings["files.eol"]).toBe("\n");
      expect(settings["files.insertFinalNewline"]).toBe(true);
      expect(settings["files.trimTrailingWhitespace"]).toBe(true);
    });
  });

  describe("lock files", () => {
    it("does not have package-lock.json", () => {
      expect(exists("package-lock.json")).toBe(false);
    });

    it("has bun.lock", () => {
      expect(exists("bun.lock")).toBe(true);
    });
  });
});
