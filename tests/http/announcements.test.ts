import { deps, send } from "#root/tests/http/gateway-harness.ts";
import { call, signedIn } from "#root/tests/http/mail-client.ts";
import { describe, expect, it } from "bun:test";

import { announcement } from "#lib/server/db/tables/index.ts";

const ROOT = "/api/admin/announcements";

const activeIds = async () => ((await (await send("/api/announcements")).json()) as { id: string }[]).map((a) => a.id);

describe("announcements", () => {
  it("creates, lists, updates and deletes", async () => {
    deps.db.delete(announcement).run();
    const admin = signedIn("admin");
    const created = await call("POST", ROOT, { cookie: admin.cookie, body: { message: "Live" } });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    expect(await activeIds()).toContain(id);
    const listed = await call("GET", ROOT, admin);
    expect(await listed.json()).toMatchObject({ limit: 20, page: 1, total: 1 });
    const later = new Date(Date.now() + 3_600_000).toISOString();
    const changed = await call("PATCH", `${ROOT}/${id}`, { cookie: admin.cookie, body: { startsAt: later } });
    expect(await changed.json()).toEqual({ id });
    expect(await activeIds()).not.toContain(id);
    expect((await call("DELETE", `${ROOT}/${id}`, admin)).status).toBe(200);
    expect((await call("DELETE", `${ROOT}/${id}`, admin)).status).toBe(404);
    expect((await call("GET", ROOT, signedIn())).status).toBe(403);
  });
});
