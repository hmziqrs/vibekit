import { expect, test } from "./html-capture";

import { ADMIN, signInByApi } from "./helpers/accounts";
import { loginAsAdmin } from "./helpers/auth";

test.describe("Org billing API", () => {
  const nonexistentOrg = "00000000-0000-0000-0000-000000000000";

  test("POST /api/orgs/:orgId/billing/cancel — requires auth", async ({ request }) => {
    const res = await request.post(`/api/orgs/${nonexistentOrg}/billing/cancel`);
    expect(res.status()).toBe(401);
  });

  test("POST /api/orgs/:orgId/billing/reactivate — requires auth", async ({ request }) => {
    const res = await request.post(`/api/orgs/${nonexistentOrg}/billing/reactivate`);
    expect(res.status()).toBe(401);
  });

  test("GET /api/orgs/:orgId/billing/subscription — requires auth", async ({ request }) => {
    const res = await request.get("/api/orgs/test/billing/subscription");
    expect(res.status()).toBe(401);
  });

  test("GET /api/orgs/:orgId/billing/invoices — requires auth", async ({ request }) => {
    const res = await request.get("/api/orgs/test/billing/invoices");
    expect(res.status()).toBe(401);
  });

  test.describe("with admin session", () => {
    test.beforeAll(async ({ browser }) => {
      const page = await browser.newPage();
      await loginAsAdmin(page);
      await page.close();
    });

    test("POST /api/orgs/:orgId/billing/cancel — nonexistent org returns 404 or 403", async ({ request }) => {
      await signInByApi(request, ADMIN);

      const res = await request.post(`/api/orgs/${nonexistentOrg}/billing/cancel`);
      expect([403, 404]).toContain(res.status());
    });

    test("POST /api/orgs/:orgId/billing/reactivate — nonexistent org returns 404 or 403", async ({ request }) => {
      await signInByApi(request, ADMIN);

      const res = await request.post(`/api/orgs/${nonexistentOrg}/billing/reactivate`);
      expect([403, 404]).toContain(res.status());
    });
  });
});
