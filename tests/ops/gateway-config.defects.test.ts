import { describe, expect, it } from "bun:test";

import { parseSize } from "#lib/server/env.server.ts";
import { PAGE_HEADERS, STRICT_TRANSPORT_SECURITY } from "#lib/server/http/security-headers.server.ts";

const RUNTIME_NAMES = ["BODY_SIZE_LIMIT", "CONNECTION_IDLE_TIMEOUT", "SHUTDOWN_TIMEOUT"];
const SERVE = "bun ./build/index.js";

const manifest = (await Bun.file("package.json").json()) as { scripts: Record<string, string> };

function limitSeenByServer(script: string, limit?: string): string {
  const command = (manifest.scripts[script] ?? "").split("&&").at(-1)?.trim() ?? "";
  expect(command).toEndWith(SERVE);
  const probe = command.replace(SERVE, `printenv BODY_SIZE_LIMIT`);
  const env = { PATH: "/usr/bin:/bin", ...(limit === undefined ? {} : { BODY_SIZE_LIMIT: limit }) };
  return Bun.spawnSync(["sh", "-c", probe], { env }).stdout.toString().trim();
}

describe("server start scripts", () => {
  for (const script of ["start", "preview"]) {
    it(`${script} gives the adapter the body size the app assumes`, () => {
      expect(parseSize("BODY_SIZE_LIMIT", limitSeenByServer(script) || "0")).toBe(54_525_952);
      expect(limitSeenByServer(script, "")).toBe("52M");
      expect(limitSeenByServer(script, "60M")).toBe("60M");
    });
  }

  for (const file of [".env.example", "README.md"]) {
    it(`${file} names the server limits`, async () => {
      const text = await Bun.file(file).text();
      for (const name of RUNTIME_NAMES) expect(text).toContain(name);
    });
  }
});

describe("security headers behind Caddy", () => {
  it("are filled in by Caddy only where the app set none, with the app's values", async () => {
    const caddyfile = await Bun.file("deploy/Caddyfile").text();
    expect(caddyfile).toContain(`?Strict-Transport-Security "${STRICT_TRANSPORT_SECURITY}"`);
    const { "Cross-Origin-Resource-Policy": _pagesOnly, ...everywhere } = PAGE_HEADERS;
    for (const [name, value] of Object.entries(everywhere)) {
      expect(caddyfile).toContain(`?${name} "${value}"`);
      expect(caddyfile).not.toContain(`>${name}`);
    }
    expect(caddyfile).not.toContain(">Strict-Transport-Security");
  });
});
