import { createUser, deps, ORIGIN, postJson, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";

import { systemConfig } from "#lib/server/db/tables/index.ts";

const cookie = sessionCookie(createUser({ role: "admin", twoFactorEnabled: true }));
const adminHeaders = { cookie, origin: ORIGIN, "content-type": "application/json" };

deps.db.insert(systemConfig).values({ key: "secret_flag", value: "hidden" }).run();

async function resolved(path: string, keys: string[], headers: Record<string, string> = {}): Promise<unknown> {
  const response = await postJson(path, { keys }, { origin: ORIGIN, ...headers });
  return response.json();
}

describe("config resolve", () => {
  it("A-05 keeps keys outside the public list from anonymous callers", async () => {
    expect(await resolved("/api/config/resolve", ["secret_flag"])).toEqual({});
  });

  it("c:B30 answers defaults for public keys without a row", async () => {
    expect(await resolved("/api/config/resolve", ["registration_enabled", "unknown"])).toEqual({
      registration_enabled: "true",
    });
  });

  it("c:B30 gives admins stored values and defaults", async () => {
    expect(await resolved("/api/admin/config/resolve", ["secret_flag", "file_upload_max_mb"], { cookie })).toEqual({
      secret_flag: "hidden",
      file_upload_max_mb: "10",
    });
  });
});

describe("config history", () => {
  it("c:B16 records a version for each change", async () => {
    for (const value of ["first", "second"]) {
      await send("/api/admin/config/maintenance_message", {
        method: "PATCH",
        headers: adminHeaders,
        body: JSON.stringify({ value }),
      });
    }
    const response = await send("/api/admin/config/history?key=maintenance_message", { headers: adminHeaders });
    const { versions } = (await response.json()) as { versions: { oldValue: string | null; newValue: string }[] };
    expect(versions.map(({ oldValue, newValue }) => [oldValue, newValue]).toSorted()).toEqual(
      [
        [null, "first"],
        ["first", "second"],
      ].toSorted(),
    );
  });
});
