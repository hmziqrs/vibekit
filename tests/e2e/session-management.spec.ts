import { expect, test } from "./html-capture";

import { ADMIN, login } from "./helpers/auth";

test.describe("session management in settings", () => {
  test("shows active sessions section", async ({ page }) => {
    await login(page, ADMIN);
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page).toHaveURL("/app/settings");
    await page.waitForLoadState("load");

    await expect(page.getByRole("heading", { name: "Active Sessions" })).toBeVisible();
  });

  test("shows current device session", async ({ page }) => {
    await login(page, ADMIN);
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page).toHaveURL("/app/settings");
    await page.waitForLoadState("load");

    await expect(page.getByText("This device").first()).toBeVisible();
  });

  test("displays browser and OS info for sessions", async ({ page }) => {
    await login(page, ADMIN);
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page).toHaveURL("/app/settings");
    await page.waitForLoadState("load");

    await expect(page.getByText(/on (macOS|Windows|Linux)/).first()).toBeVisible();
  });
});
