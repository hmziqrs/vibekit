import { setMaintenance } from "#root/tests/http/gateway-harness.ts";
import { register, signedIn } from "#root/tests/http/auth-client.ts";
import { afterEach, describe, expect, it } from "bun:test";

afterEach(() => setMaintenance(false));

async function impersonating() {
  const admin = await signedIn({ role: "admin", twoFactorEnabled: true });
  const target = await register();
  const response = await admin.browser.post(`/api/admin/users/${target.id}/impersonate`, { reason: "support" });
  const { sessionToken } = (await response.json()) as { sessionToken: string };
  return { admin, sessionToken };
}

describe("maintenance mode", () => {
  it("lets an impersonating admin stop", async () => {
    const { admin, sessionToken } = await impersonating();
    setMaintenance(true);
    expect((await admin.browser.request("/api/api-keys")).status).toBe(503);

    const stopped = await admin.browser.post(`/api/admin/users/${sessionToken}/stop-impersonate`, { sessionToken });

    expect(stopped.status).toBe(200);
    expect(await admin.browser.sessionUser()).toMatchObject({ id: admin.id });
  });

  it("still blocks the stop route for a session that is not impersonating", async () => {
    const user = await signedIn();
    setMaintenance(true);

    const response = await user.browser.post("/api/admin/users/x/stop-impersonate", { sessionToken: "x" });

    expect(response.status).toBe(503);
  });
});
