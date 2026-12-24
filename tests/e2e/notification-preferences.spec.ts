import { expect, test } from "./html-capture";

import { login } from "./helpers/auth";

test.describe.configure({ mode: "serial" });

test.describe("Notification Preferences", () => {
  test("loads notification preferences page", async ({ page }) => {
    await login(page, { email: "user@vibekit.local", password: "User12345678" });
    await page.goto("/app/settings/notifications", { waitUntil: "load" });

    await expect(page.getByRole("heading", { name: /notification preferences/i })).toBeVisible();
    await expect(page.getByText("Choose how you want to be notified")).toBeVisible();
  });

  test("renders all notification types", async ({ page }) => {
    await login(page, { email: "user@vibekit.local", password: "User12345678" });
    await page.goto("/app/settings/notifications", { waitUntil: "load" });

    const types = ["Broadcasts", "Billing", "Security", "Comments", "Organizations", "General"];
    for (const type of types) {
      await expect(page.getByRole("cell", { exact: true, name: type })).toBeVisible();
    }
  });

  test("renders channel column headers", async ({ page }) => {
    await login(page, { email: "user@vibekit.local", password: "User12345678" });
    await page.goto("/app/settings/notifications", { waitUntil: "load" });

    await expect(page.getByRole("columnheader", { name: "In-App" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Email" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Push" })).toBeVisible();
  });

  test("renders toggle switches for each type and channel", async ({ page }) => {
    await login(page, { email: "user@vibekit.local", password: "User12345678" });
    await page.goto("/app/settings/notifications", { waitUntil: "load" });

    const switches = page.getByRole("switch");
    await expect(switches).toHaveCount(18);
  });

  test("toggle switch sends PATCH request", async ({ page }) => {
    await login(page, { email: "user@vibekit.local", password: "User12345678" });
    await page.goto("/app/settings/notifications", { waitUntil: "load" });

    const firstSwitch = page.getByRole("switch", { name: "Broadcasts In-App" }).first();
    await expect(firstSwitch).toBeVisible();

    const responsePromise = page.waitForResponse(
      (resp) => resp.url().includes("/api/notifications/preferences") && resp.request().method() === "PATCH",
    );

    await firstSwitch.click();
    const response = await responsePromise;
    expect(response.status()).toBeLessThan(500);
  });

  test("shows auto-save hint text", async ({ page }) => {
    await login(page, { email: "user@vibekit.local", password: "User12345678" });
    await page.goto("/app/settings/notifications", { waitUntil: "load" });

    await expect(page.getByText(/Changes are saved automatically/)).toBeVisible();
  });

  test("shows loading skeleton before data loads", async ({ page }) => {
    await login(page, { email: "user@vibekit.local", password: "User12345678" });

    const held = Promise.withResolvers<void>();
    await page.route("**/api/notifications/preferences", async (route) => {
      await held.promise;
      await route.continue();
    });

    await page.goto("/app/settings/notifications");

    const skeletons = page.locator(".animate-pulse");
    await expect(skeletons.first()).toBeVisible({ timeout: 3000 });
    await expect(page.locator("tr:not(table tr)")).toHaveCount(0);
    held.resolve();
  });
});
