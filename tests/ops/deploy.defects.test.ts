import { afterEach, describe, expect, it, setDefaultTimeout } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parseSize } from "#lib/server/env.server.ts";

const SEVERAL_SHELL_DEPLOYS_MS = 30_000;
setDefaultTimeout(SEVERAL_SHELL_DEPLOYS_MS);

const STUBS: Record<string, string> = {
  runuser: 'shift 3\nexec "$@"',
  flock: "exit 0",
  sleep: "exit 0",
  systemctl: 'echo "systemctl $1" >> "$CALLS"',
  curl: 'echo health >> "$CALLS"\ngrep -q broken build/version && exit 22\nexit 0',
  git: [
    'echo "git $*" >> "$CALLS"',
    'case "$1" in',
    '  pull) cp "$UPSTREAM" version ;;',
    "  rev-parse) cat version ;;",
    '  reset) echo "$3" > version ;;',
    "esac",
  ].join("\n"),
  bun: [
    'echo "bun $*" >> "$CALLS"',
    'case "$*" in',
    '  "run build") mkdir -p build && cp version build/version ;;',
    '  "run db:migrate") echo "schema $(cat version)" > "$DATABASE_PATH" ;;',
    '  *scripts/backup.ts) mkdir -p "$BACKUP_DIR" && cp "$DATABASE_PATH" "$BACKUP_DIR/day.db" && echo "$BACKUP_DIR/day.db" ;;',
    "esac",
  ].join("\n"),
};

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

const read = (path: string) => Bun.spawnSync(["cat", path]).stdout.toString().trim();
const caddyfile = read("deploy/Caddyfile");
const unit = read("deploy/vibekit.service");

async function host() {
  const root = mkdtempSync(join(tmpdir(), "vibekit-deploy-"));
  roots.push(root);
  const app = join(root, "app");
  const state = join(root, "state");
  const bin = join(root, "bin");
  mkdirSync(join(app, ".git"), { recursive: true });
  mkdirSync(state);
  const stub = async (name: string, body: string) => {
    await Bun.write(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  for (const [name, body] of Object.entries(STUBS)) await stub(name, body);
  const calls = join(root, "calls");
  const upstream = join(root, "upstream");
  return {
    state,
    stub,
    database: join(state, "vibekit.db"),
    serving: () => read(join(app, "build", "version")),
    calls: () => read(calls).split("\n"),
    async deploy(version: string) {
      await Bun.write(upstream, `${version}\n`);
      await Bun.write(calls, "");
      const run = Bun.spawnSync(["bash", join(process.cwd(), "deploy/deploy.sh")], {
        env: {
          PATH: `${bin}:/usr/bin:/bin`,
          APP_DIR: app,
          STATE_DIR: state,
          LOCK_FILE: join(root, "lock"),
          HEALTH_ATTEMPTS: "2",
          CALLS: calls,
          UPSTREAM: upstream,
        },
      });
      return { code: run.exitCode, log: run.stderr.toString() };
    },
  };
}

describe("deploy.sh", () => {
  it("backs up an existing database before migrating and can be rerun", async () => {
    const server = await host();
    expect((await server.deploy("v1")).code).toBe(0);
    expect(server.calls().some((call) => call.includes("backup.ts"))).toBe(false);
    for (let run = 0; run < 2; run++) expect((await server.deploy("v2")).code).toBe(0);
    const calls = server.calls();
    const at = (part: string) => calls.findIndex((call) => call.includes(part));
    expect(at("systemctl stop")).toBeLessThan(at("backup.ts"));
    expect(at("backup.ts")).toBeLessThan(at("db:migrate"));
    expect(at("db:migrate")).toBeLessThan(at("systemctl start"));
    expect(server.serving()).toBe("v2");
  });

  it("restores the database and the previous release when the health check fails", async () => {
    const server = await host();
    await server.deploy("v1");
    const failed = await server.deploy("broken");
    expect(failed.code).toBe(1);
    expect(failed.log).toContain("previous release is running again");
    expect(server.calls()).toContain("git reset --keep v1");
    expect(server.serving()).toBe("v1");
    expect(read(server.database)).toBe("schema v1");
  });

  it("keeps the last healthy release as the target across repeated failures", async () => {
    const server = await host();
    await server.deploy("v1");
    await server.deploy("broken");
    expect((await server.deploy("broken")).code).toBe(1);
    expect(server.serving()).toBe("v1");
    expect(read(server.database)).toBe("schema v1");
  });

  it("keeps the live database when the backup cannot be copied back", async () => {
    const server = await host();
    await server.deploy("v1");
    await server.stub("cp", 'case "$2" in *.restore) echo part > "$2"; exit 1 ;; esac\nexec /bin/cp "$@"');
    const failed = await server.deploy("broken");
    expect(failed.log).toContain("database restore failed, service left stopped");
    expect(read(server.database)).toBe("schema broken");
    expect(server.calls().at(-1)).toBe("systemctl stop");
  });

  it("does not call a half-restored release running", async () => {
    const server = await host();
    await server.deploy("v1");
    await server.stub("git", `${STUBS["git"]}\n[ "$1" != reset ]`);
    const failed = await server.deploy("broken");
    expect(failed.log).toContain("restoring the previous release failed, service left stopped");
    expect(server.calls().at(-1)).toBe("git reset --keep v1");
  });

  it("leaves the service stopped when the first release is unhealthy", async () => {
    const server = await host();
    const failed = await server.deploy("broken");
    expect(failed.code).toBe(1);
    expect(server.calls().at(-1)).toBe("systemctl stop");
    expect(existsSync(join(server.state, "release", "build"))).toBe(false);
  });
});

describe("deploy configuration", () => {
  it("c:B55 carries the cache rules over, with the feed at /blog/feed.xml", () => {
    expect(caddyfile).toContain('header /blog/feed.xml ?Cache-Control "public, max-age=300');
    expect(caddyfile).not.toMatch(/\s\/feed\.xml/);
    expect(caddyfile).toContain('header /_brand/textures/* ?Cache-Control "public, max-age=31536000, immutable"');
    expect(caddyfile).toContain('header /sw.js >Cache-Control "no-cache"');
  });

  it("leaves hashed files to the server, so a missing one is never cached as immutable", () => {
    const immutable = caddyfile.split("\n").filter((line) => line.includes("/_app/immutable/"));
    expect(immutable).toHaveLength(1);
    expect(immutable[0]).toMatch(/^\s*@pages not path .*\/_app\/immutable\/\*/);
  });

  it("sets Origin only for the one-click unsubscribe POST", () => {
    expect(caddyfile).toMatch(/@unsubscribe \{\s+method POST\s+path \/api\/newsletter\/unsubscribe\s+\}/);
    expect(caddyfile.match(/request_header .*Origin.*/g)).toEqual([
      "request_header @unsubscribe Origin https://vibekit.link",
    ]);
  });

  it("agrees with the unit on body size and stop time", () => {
    const limit = /BODY_SIZE_LIMIT=(\S+)/.exec(unit)?.[1] ?? "";
    expect(caddyfile).toContain(`max_size ${parseSize("BODY_SIZE_LIMIT", limit)}`);
    const drain = Number(/SHUTDOWN_TIMEOUT=(\d+)/.exec(unit)?.[1]);
    expect(Number(/TimeoutStopSec=(\d+)/.exec(unit)?.[1])).toBeGreaterThan(drain + 5);
  });
});
