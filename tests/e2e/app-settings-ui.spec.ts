import { expect, test } from "./html-capture";

import { USER, login } from "./helpers/auth";

test.describe.configure({ mode: "serial" });

test.describe("app settings page", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, USER);
  });

  test("renders settings page with heading", async ({ page }) => {
    await page.goto("/app/settings", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 15_000,
    });
  });

  test("shows change password section", async ({ page }) => {
    await page.goto("/app/settings", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("heading", { exact: true, name: "Change Password" })).toBeVisible();
  });

  test("shows two-factor authentication section", async ({ page }) => {
    await page.goto("/app/settings", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("heading", { exact: true, name: "Two-Factor Authentication" })).toBeVisible();
  });

  test("shows active sessions section", async ({ page }) => {
    await page.goto("/app/settings", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("heading", { exact: true, name: "Active Sessions" })).toBeVisible();
  });

  test("shows export data section", async ({ page }) => {
    await page.goto("/app/settings", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("heading", { exact: true, name: "Export Your Data" })).toBeVisible();
  });

  test("shows delete account section", async ({ page }) => {
    await page.goto("/app/settings", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("heading", { exact: true, name: "Delete Account" })).toBeVisible();
  });

  test("change password form has required inputs", async ({ page }) => {
    await page.goto("/app/settings", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 15_000,
    });
    const passwordSection = page.getByRole("button", { name: "Change Password" });
    await expect(passwordSection).toBeVisible();
  });

  test("delete account requires confirmation text", async ({ page }) => {
    await page.goto("/app/settings", { waitUntil: "load" });
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible({
      timeout: 15_000,
    });
    const deleteBtn = page.getByRole("button", { name: "Delete Account" }).first();
    await deleteBtn.click();
    await expect(page.getByRole("alertdialog").getByRole("textbox")).toBeVisible();
  });
});
