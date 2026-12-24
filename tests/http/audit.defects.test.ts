import { createUser, deps, ORIGIN, send, sessionCookie } from "#root/tests/http/gateway-harness.ts";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";

import { auditLog } from "#lib/server/db/tables/index.ts";

const adminId = createUser({ role: "admin", twoFactorEnabled: true });
const cookie = sessionCookie(adminId);

function call(method: string, path: string, body?: unknown) {
  return send(path, {
    method,
    headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

const entriesOn = (entityId: string) => deps.db.select().from(auditLog).where(eq(auditLog.entityId, entityId)).all();
const actionsOn = (entityId: string) => entriesOn(entityId).map((entry) => entry.action);

describe("audit entries of admin writes", () => {
  it("c:B25 records every feature flag write", async () => {
    const root = "/api/admin/feature-flags";
    await call("POST", root, { key: "audited-flag", name: "Audited" });
    await call("PATCH", `${root}/audited-flag`, { name: "Renamed" });
    await call("POST", `${root}/audited-flag/toggle`, { enabled: true });
    await call("POST", `${root}/audited-flag/kill-switch`);
    await call("DELETE", `${root}/audited-flag`);
    expect(actionsOn("audited-flag").toSorted()).toEqual([
      "feature_flag.create",
      "feature_flag.delete",
      "feature_flag.kill_switch",
      "feature_flag.toggle",
      "feature_flag.update",
    ]);
    expect(entriesOn("audited-flag").every((entry) => entry.userId === adminId)).toBe(true);
  });

  it("c:B25 records every experiment write", async () => {
    const root = "/api/admin/experiments";
    const variants = [
      { name: "Control", isControl: true, trafficPercentage: 50 },
      { name: "B", trafficPercentage: 50 },
    ];
    await call("POST", root, { key: "audited-test", name: "Audited", targetMetric: "signup", variants });
    await call("PATCH", `${root}/audited-test`, { status: "running" });
    await call("DELETE", `${root}/audited-test`);
    expect(actionsOn("audited-test").toSorted()).toEqual([
      "experiment.create",
      "experiment.delete",
      "experiment.update",
    ]);
  });

  it("c:B25 records nothing for a write to an unknown key", async () => {
    await call("PATCH", "/api/admin/feature-flags/missing", { name: "x" });
    await call("POST", "/api/admin/feature-flags/missing/toggle", { enabled: true });
    await call("PATCH", "/api/admin/experiments/missing", { name: "x" });
    expect(actionsOn("missing")).toEqual([]);
  });
});
