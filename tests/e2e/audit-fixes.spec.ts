import { expect, test } from "./html-capture";

import { loginAsAdmin } from "./helpers/auth";

test.describe("Audit Fixes E2E", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("profile bio should persist after save", async ({ page }) => {
    await page.goto("/app/profile");

    await page.getByRole("button", { name: "Edit" }).click();

    const bioText = `E2E test bio ${Date.now()}`;
    await page.getByRole("textbox", { name: "Bio" }).fill(bioText);

    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText(bioText)).toBeVisible({ timeout: 5000 });

    await page.reload();
    await expect(page.getByText(bioText)).toBeVisible();
  });

  test("admin audit log page should load with pagination", async ({ page }) => {
    const entriesPastOnePage = 51;
    const key = `audit-pagination-${Date.now()}`;
    const created = await page.request.post("/api/admin/feature-flags", {
      data: { environment: "development", key, name: "Audit pagination" },
    });
    expect(created.status()).toBe(201);
    for (let entry = 0; entry < entriesPastOnePage; entry++) {
      const toggled = await page.request.post(`/api/admin/feature-flags/${key}/toggle`, {
        data: { enabled: entry % 2 === 0 },
      });
      expect(toggled.status()).toBe(200);
    }
    expect((await page.request.delete(`/api/admin/feature-flags/${key}`)).status()).toBe(200);
    await page.goto("/admin/audit");

    await expect(page.getByRole("heading", { name: "Audit Log" })).toBeVisible();

    await expect(page.getByText(/1–50 of \d+/)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Pages" })).toBeVisible();

    await expect(
      page.getByRole("group", { name: "Action" }).getByRole("button", { name: "All Actions" }),
    ).toBeVisible();
    await expect(page.getByRole("group", { name: "Action" }).getByRole("button", { name: "Create" })).toBeVisible();
  });

  test("webhooks page should load without errors", async ({ page }) => {
    await page.goto("/app/settings/webhooks");

    await expect(page.getByRole("heading", { name: "Webhooks" })).toBeVisible();

    await expect(page.getByRole("button", { name: "Add Endpoint" })).toBeVisible();

    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.reload();
    await page.waitForLoadState("load");
    expect(errors).toHaveLength(0);
  });

  test("organization list should load", async ({ page }) => {
    const created = await page.request.post("/api/orgs", {
      data: { name: "Audit Fixes Org", slug: `audit-fixes-${Date.now()}` },
    });
    expect(created.status()).toBe(201);
    await page.goto("/app/organizations");

    await expect(page.getByRole("heading", { name: "Organizations" })).toBeVisible();
    await expect(page.getByRole("button", { name: "New Organization" })).toBeVisible();

    const orgLinks = page.locator('a[href*="/app/organizations/"]');
    await expect(orgLinks.first()).toBeVisible();
  });
});
