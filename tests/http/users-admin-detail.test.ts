import { errorOf, send } from "#root/tests/http/gateway-harness.ts";
import { call, createOrg, join, person } from "#root/tests/http/orgs-client.ts";
import { describe, expect, it } from "bun:test";

describe("admin user detail API", () => {
  it("requires authentication", async () => {
    const response = await send("/api/admin/users/test-id");
    expect(response.status).toBe(401);
  });
});

describe("organization leave API", () => {
  it("requires authentication", async () => {
    const response = await send("/api/orgs/test-org/leave", { method: "POST" });
    expect(response.status).toBe(401);
  });

  it("does not let the owner leave", async () => {
    const owner = person();
    const org = await createOrg(owner);
    const response = await call(owner, "POST", `/api/orgs/${org.id}/leave`);
    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("forbidden");
  });

  it.each(["member", "admin", "viewer"])("lets a %s leave", async (role) => {
    const owner = person();
    const org = await createOrg(owner);
    const guest = await join(owner, org.id, role);
    expect((await call(guest, "POST", `/api/orgs/${org.id}/leave`)).status).toBe(200);
  });
});
