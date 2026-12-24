import { expect, test } from "./html-capture";

import { goToAdmin } from "./helpers/auth";

test.describe("Admin Feature Flags — Toggle and Delete", () => {
  test.beforeEach(async ({ page }) => {
    await goToAdmin(page);
    await page.goto("/admin/feature-flags");
    await page.waitForLoadState("load");
  });

  test("toggles an existing flag on and off", async ({ page }) => {
    const createRes = await page.request.post("/api/admin/feature-flags", {
      data: {
        description: "E2E toggle test",
        environment: "development",
        key: `e2e-toggle-${Date.now()}`,
        name: "E2E Toggle Test",
      },
      headers: { "Content-Type": "application/json" },
    });
    expect(createRes.ok()).toBe(true);
    const flag = (await createRes.json()) as { key: string };

    await page.reload();
    await page.waitForLoadState("load");

    const flagRow = page.locator(`tr:has-text("${flag.key}")`);
    await expect(flagRow).toBeVisible();

    const before = await flagRow.textContent();
    await flagRow.getByRole("button").first().click();
    await expect(flagRow).not.toHaveText(before ?? "");
  });

  test("deletes a feature flag", async ({ page }) => {
    const createRes = await page.request.post("/api/admin/feature-flags", {
      data: {
        description: "E2E delete test",
        environment: "development",
        key: `e2e-delete-${Date.now()}`,
        name: "E2E Delete Test",
      },
      headers: { "Content-Type": "application/json" },
    });
    expect(createRes.ok()).toBe(true);
    const flag = (await createRes.json()) as { key: string };

    await page.reload();
    await page.waitForLoadState("load");

    const flagRow = page.locator(`tr:has-text("${flag.key}")`);
    await expect(flagRow).toBeVisible();

    await flagRow.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(flagRow).not.toBeVisible();
  });

  test("API returns flag after creation", async ({ page }) => {
    const key = `e2e-api-${Date.now()}`;
    const createRes = await page.request.post("/api/admin/feature-flags", {
      data: {
        description: "API test flag",
        environment: "development",
        key,
        name: "E2E API Test",
      },
      headers: { "Content-Type": "application/json" },
    });
    expect(createRes.ok()).toBe(true);
    const body = await createRes.json();
    expect(body.key).toBe(key);
  });

  test("API rejects duplicate flag key", async ({ page }) => {
    const key = `e2e-dup-${Date.now()}`;
    await page.request.post("/api/admin/feature-flags", {
      data: {
        environment: "development",
        key,
        name: "Dup Test 1",
      },
      headers: { "Content-Type": "application/json" },
    });
    const dupRes = await page.request.post("/api/admin/feature-flags", {
      data: {
        environment: "development",
        key,
        name: "Dup Test 2",
      },
      headers: { "Content-Type": "application/json" },
    });
    expect(dupRes.status()).toBe(409);
  });
});
